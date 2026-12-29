# Izdosh voice sales setup

The admin page at `/admin/voice-sales` uses ElevenLabs Campaign Manager for outbound phone campaigns and reads campaign/call status from ElevenLabs. Inbound calls reach the same agent after the phone number is assigned to it in ElevenLabs. The old `/admin/ai-department/voice-sales` path redirects here so saved links keep working.

## Railway and ElevenLabs

Set these Railway service variables and redeploy:

```text
ELEVENLABS_API_KEY=<server-side API key with Conversational AI permissions>
ELEVENLABS_PHONE_NUMBER_ID=<optional; set when more than one number is assigned>
```

The API key needs permissions to list/create Conversational AI tools and create/read agents. In the admin Voice Sales page, click **ElevenLabs agentini avtomatik yaratish** once. This creates the agent and payment-link webhook, attaches the tool, loads published course names/prices, and stores the returned agent ID in Supabase. You do not need to create an agent manually or set `ELEVENLABS_AGENT_ID`; that variable remains an optional legacy fallback. Railway must also have the existing Supabase variables.

Creating the agent does not provide a phone line. For inbound and outbound, import a Twilio, SIP trunk, or Exotel number into ElevenLabs and assign it to the generated agent. For outbound-only tests, a verified Twilio caller ID can use your existing number; set its imported phone number ID as `ELEVENLABS_PHONE_NUMBER_ID`.

Apply `supabase/migrations/202612230001_voice_sales_consent.sql` to the live Supabase project before deploying this page. New registrations will have an optional, separate voice-call consent. Existing accounts stay opted out until the account holder enables it in Profile. Turning it off removes that person from future campaign eligibility.

The consent and agent-settings migrations must be applied to the live Supabase project; deploying the app does not run SQL migrations. Browser QA uses the stored agent and API key; a phone number is needed for real inbound/outbound phone calls.

The initial campaign policy uses Asia/Tashkent, Monday–Saturday 10:00–18:00, one short retry, at most three calls per recipient, and up to two callbacks. Change these limits only after checking the rules and expectations for the people being called.

## Existing agent limitations

The generated agent receives a `izdosh_create_payment_link` webhook tool. It validates the ElevenLabs conversation and returns a published course link and selected tier price. It does not send SMS: there is no SMS provider configured in the project, and voice-call consent does not grant SMS marketing consent. The agent must say clearly that it could not text the link and offer to read the URL aloud. SMS can be enabled later with separately recorded consent and a configured provider such as Eskiz.

The supplied agent has `record_voice=true` and indefinite retention (`retention_days=-1`). Set an explicit retention period and update its recording disclosure before using it with real customers. Uzbek and Russian speech recognition are configured; dialect and mixed-language accuracy still need evaluation against real, consented sample calls before broad use.
