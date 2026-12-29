# Bunny Stream setup

Lesson videos upload directly from the admin browser to Bunny Stream with TUS. The app server creates the Bunny video, signs the upload, and stores the Bunny video ID on the lesson after the upload finishes.

## Railway variables

In Bunny, open **Stream** and select the video library used for Izdosh. Add these values under the Railway service's **Variables**:

| Railway variable | Bunny value |
| --- | --- |
| `BUNNY_STREAM_LIBRARY_ID` | The numeric ID of the Stream video library |
| `BUNNY_STREAM_API_KEY` | The Stream API key for that library (used by the Video Library API) |
| `BUNNY_STREAM_TOKEN_AUTH_KEY` | The library's token authentication/security key (used to sign student player URLs) |

The API key and token authentication key are different credentials. Keep all three server-side; do not add them as `NEXT_PUBLIC_*` variables or paste them into lesson fields. Redeploy the Railway service after saving the variables.

## Verify before uploading

1. Open any lesson in the Izdosh admin panel.
2. In **Video darsi**, click **Ulanishni tekshirish**.
3. Continue when it reports that the API and player token key are connected. If it reports a missing value, rejected API key, or missing library, correct the corresponding Railway variable and redeploy.
4. Choose a video file. Keep the browser tab open until upload reaches 100% and the lesson page refreshes.
5. Bunny needs time to encode the video after upload. Preview it in the admin page, then open the lesson as an enrolled student and verify playback.

The connection check only verifies server access to the library and presence of the player token key. It does not upload a video or verify encoding/playback; those require the preview steps above.

## Upload behavior

The browser sends the video file directly to Bunny using resumable TUS upload. The app server does not proxy the large file. If upload fails, select the file again to start a new upload. Do not delete a lesson video until the replacement has uploaded and is playable.
