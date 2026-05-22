from __future__ import annotations

import asyncio
import logging

import aiohttp

from model_service import call_model

log = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO)


async def process_all_images(
    rows: list[dict[str, str]],
    attributes: list[str],
    batch_size: int,
    provider: str,
    model: str,
    api_key: str,
    progress_callback,
    cancel_event: asyncio.Event,
) -> list[dict[str, str]]:
    semaphore = asyncio.Semaphore(batch_size)
    headers = {"User-Agent": "AttributeTagger/1.0", "Accept": "image/*,*/*"}

    async with aiohttp.ClientSession(headers=headers) as session:
        tasks = []
        for i, row in enumerate(rows):
            task = asyncio.create_task(
                _process_row(
                    session, row, attributes, semaphore, i,
                    provider, model, api_key, progress_callback, cancel_event,
                )
            )
            tasks.append(task)
        await asyncio.gather(*tasks)

    return rows


async def _process_row(
    session: aiohttp.ClientSession,
    row: dict[str, str],
    attributes: list[str],
    semaphore: asyncio.Semaphore,
    index: int,
    provider: str,
    model: str,
    api_key: str,
    progress_callback,
    cancel_event: asyncio.Event,
) -> None:
    if cancel_event.is_set():
        return

    async with semaphore:
        if cancel_event.is_set():
            return

        attribute_list = ", ".join(attributes)
        prompt = (
            f"Look at this image and determine which of the following attributes "
            f"are present: [{attribute_list}]. "
            f"Return ONLY the matching attributes as a comma-separated list with no "
            f"extra text. If none match, return exactly: none"
        )

        try:
            result = await _call_with_retry(
                provider, model, api_key, prompt, row["imageUrl"], session
            )
            if not cancel_event.is_set():
                row["attributes"] = result
        except Exception as e:
            log.error("Error processing row %d: %s", index, e)
            row["attributes"] = ""

    if not cancel_event.is_set():
        progress_callback(index, row)


async def _call_with_retry(
    provider: str,
    model: str,
    api_key: str,
    prompt: str,
    image_url: str,
    session: aiohttp.ClientSession,
    max_retries: int = 3,
) -> str:
    for attempt in range(max_retries):
        try:
            return await call_model(provider, model, api_key, prompt, image_url, session)
        except Exception as e:
            if attempt == max_retries - 1:
                log.error("Failed after %d retries: %s", max_retries, e)
                return ""
            log.info("Attempt %d failed: %s, retrying...", attempt + 1, e)
            await asyncio.sleep(2**attempt)
    return ""
