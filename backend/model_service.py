from __future__ import annotations

import base64
import logging

import aiohttp
from google import genai
from google.genai import types as genai_types
from openai import AsyncOpenAI
from anthropic import AsyncAnthropic

log = logging.getLogger(__name__)

GOOGLE_STORAGE_HOSTS = ("storage.googleapis.com", "firebasestorage.googleapis.com")


def _is_google_url(url: str) -> bool:
    return any(host in url for host in GOOGLE_STORAGE_HOSTS)


async def call_model(
    provider: str,
    model: str,
    api_key: str,
    prompt: str,
    image_url: str,
    session: aiohttp.ClientSession,
) -> str:
    if provider == "gemini":
        return await _call_gemini(model, api_key, prompt, image_url, session)
    elif provider == "openai":
        return await _call_openai(model, api_key, prompt, image_url)
    elif provider == "anthropic":
        return await _call_anthropic(model, api_key, prompt, image_url, session)
    else:
        raise ValueError(f"Unknown provider: {provider}")


async def _call_gemini(
    model: str,
    api_key: str,
    prompt: str,
    image_url: str,
    session: aiohttp.ClientSession,
) -> str:
    client = genai.Client(api_key=api_key)

    if _is_google_url(image_url):
        response = await client.aio.models.generate_content(
            model=model,
            contents=[
                genai_types.Part.from_text(text=prompt),
                genai_types.Part.from_uri(file_uri=image_url, mime_type="image/jpeg"),
            ],
        )
    else:
        image_bytes, content_type = await _download_image(session, image_url)
        if image_bytes is None:
            # Fallback to URI
            response = await client.aio.models.generate_content(
                model=model,
                contents=[
                    genai_types.Part.from_text(text=prompt),
                    genai_types.Part.from_uri(file_uri=image_url, mime_type="image/jpeg"),
                ],
            )
        else:
            response = await client.aio.models.generate_content(
                model=model,
                contents=[
                    genai_types.Part.from_text(text=prompt),
                    genai_types.Part.from_bytes(data=image_bytes, mime_type=content_type),
                ],
            )

    result = response.text.strip() if response.text else ""
    return "" if result.lower() == "none" else result


async def _call_openai(
    model: str,
    api_key: str,
    prompt: str,
    image_url: str,
) -> str:
    client = AsyncOpenAI(api_key=api_key)

    response = await client.chat.completions.create(
        model=model,
        messages=[
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": image_url}},
                ],
            }
        ],
        max_tokens=300,
    )

    result = response.choices[0].message.content.strip() if response.choices[0].message.content else ""
    return "" if result.lower() == "none" else result


async def _call_anthropic(
    model: str,
    api_key: str,
    prompt: str,
    image_url: str,
    session: aiohttp.ClientSession,
) -> str:
    client = AsyncAnthropic(api_key=api_key)

    # Anthropic requires base64 image data (doesn't support URLs directly)
    image_bytes, content_type = await _download_image(session, image_url)
    if image_bytes is None:
        log.warning("Cannot download image for Anthropic: %s", image_url)
        return ""

    b64_data = base64.b64encode(image_bytes).decode("utf-8")

    response = await client.messages.create(
        model=model,
        max_tokens=300,
        messages=[
            {
                "role": "user",
                "content": [
                    {
                        "type": "image",
                        "source": {
                            "type": "base64",
                            "media_type": content_type,
                            "data": b64_data,
                        },
                    },
                    {"type": "text", "text": prompt},
                ],
            }
        ],
    )

    result = response.content[0].text.strip() if response.content else ""
    return "" if result.lower() == "none" else result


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
