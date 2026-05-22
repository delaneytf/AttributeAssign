from __future__ import annotations

import asyncio
import logging
import os

import aiohttp
from google import genai
from google.genai import types

log = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO)

GOOGLE_STORAGE_HOSTS = ("storage.googleapis.com", "firebasestorage.googleapis.com")


def _get_client() -> genai.Client:
    api_key = os.environ.get("GEMINI_API_KEY", "")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY environment variable is not set")
    return genai.Client(api_key=api_key)


def _is_google_url(url: str) -> bool:
    return any(host in url for host in GOOGLE_STORAGE_HOSTS)


async def process_single_image(
    client: genai.Client,
    session: aiohttp.ClientSession,
    image_url: str,
    attributes: list[str],
    semaphore: asyncio.Semaphore,
    cancel_event: asyncio.Event,
) -> str:
    async with semaphore:
        if cancel_event.is_set():
            return ""

        attribute_list = ", ".join(attributes)
        prompt = (
            f"Look at this image and determine which of the following attributes "
            f"are present: [{attribute_list}]. "
            f"Return ONLY the matching attributes as a comma-separated list with no "
            f"extra text. If none match, return exactly: none"
        )

        # For Google-hosted URLs, use from_uri directly (Gemini can access them natively)
        if _is_google_url(image_url):
            return await _call_gemini_with_uri(client, prompt, image_url)

        # For other URLs, download first then send bytes
        image_bytes, content_type = await _download_image(session, image_url)

        if cancel_event.is_set():
            return ""

        if image_bytes is not None:
            return await _call_gemini_with_retry(client, prompt, image_bytes, content_type)

        # Fallback: if download failed, try from_uri anyway
        log.info("Download failed for %s, trying from_uri fallback", image_url)
        return await _call_gemini_with_uri(client, prompt, image_url)


async def _download_image(
    session: aiohttp.ClientSession, url: str
) -> tuple[bytes | None, str]:
    try:
        async with session.get(url, timeout=aiohttp.ClientTimeout(total=30)) as resp:
            if resp.status != 200:
                log.warning("Failed to download image %s: HTTP %d", url, resp.status)
                return None, ""
            image_bytes = await resp.read()
            content_type = resp.headers.get("Content-Type", "image/jpeg")
            if ";" in content_type:
                content_type = content_type.split(";")[0].strip()
            return image_bytes, content_type
    except Exception as e:
        log.warning("Error downloading image %s: %s", url, e)
        return None, ""


async def _call_gemini_with_uri(
    client: genai.Client,
    prompt: str,
    image_url: str,
    max_retries: int = 3,
) -> str:
    for attempt in range(max_retries):
        try:
            response = await client.aio.models.generate_content(
                model="gemini-2.5-flash",
                contents=[
                    types.Part.from_text(text=prompt),
                    types.Part.from_uri(file_uri=image_url, mime_type="image/jpeg"),
                ],
            )
            result = response.text.strip() if response.text else ""
            if result.lower() == "none":
                return ""
            return result
        except Exception as e:
            if attempt == max_retries - 1:
                log.error("Gemini from_uri failed after %d retries for %s: %s", max_retries, image_url, e)
                return ""
            log.info("Gemini from_uri attempt %d failed: %s, retrying...", attempt + 1, e)
            await asyncio.sleep(2**attempt)
    return ""


async def _call_gemini_with_retry(
    client: genai.Client,
    prompt: str,
    image_bytes: bytes,
    content_type: str,
    max_retries: int = 3,
) -> str:
    for attempt in range(max_retries):
        try:
            response = await client.aio.models.generate_content(
                model="gemini-2.5-flash",
                contents=[
                    types.Part.from_text(text=prompt),
                    types.Part.from_bytes(data=image_bytes, mime_type=content_type),
                ],
            )
            result = response.text.strip() if response.text else ""
            if result.lower() == "none":
                return ""
            return result
        except Exception as e:
            if attempt == max_retries - 1:
                log.error("Gemini API failed after %d retries: %s", max_retries, e)
                return ""
            log.info("Gemini API attempt %d failed: %s, retrying...", attempt + 1, e)
            await asyncio.sleep(2**attempt)
    return ""


async def process_all_images(
    rows: list[dict[str, str]],
    attributes: list[str],
    batch_size: int,
    progress_callback,
    cancel_event: asyncio.Event,
) -> list[dict[str, str]]:
    client = _get_client()
    semaphore = asyncio.Semaphore(batch_size)

    headers = {"User-Agent": "AttributeTagger/1.0", "Accept": "image/*,*/*"}
    async with aiohttp.ClientSession(headers=headers) as session:
        tasks = []
        for i, row in enumerate(rows):
            task = asyncio.create_task(
                _process_row(client, session, row, attributes, semaphore, i, progress_callback, cancel_event)
            )
            tasks.append(task)
        await asyncio.gather(*tasks)

    return rows


async def _process_row(
    client: genai.Client,
    session: aiohttp.ClientSession,
    row: dict[str, str],
    attributes: list[str],
    semaphore: asyncio.Semaphore,
    index: int,
    progress_callback,
    cancel_event: asyncio.Event,
) -> None:
    if cancel_event.is_set():
        return

    try:
        result = await process_single_image(
            client, session, row["imageUrl"], attributes, semaphore, cancel_event
        )
        if not cancel_event.is_set():
            row["attributes"] = result
    except Exception as e:
        log.error("Error processing row %d: %s", index, e)
        row["attributes"] = ""

    if not cancel_event.is_set():
        progress_callback(index, row)
