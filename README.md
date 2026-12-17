# Study Sidekick 1.1 for Windows
Screen text recognition runs locally. Ask Sidekick sends the contents of Notes to the hosted study service for an explanation, hints, or practice questions. Review the text before sending it and use only material you have permission to share. Version 1.1 does not use a personal API key. Earlier versions still require one.

## Privacy
Only Ask Sidekick (including Ctrl+Enter) submits notes. The service receives the notes, mode and a random installation identifier. It sends the notes and study instructions to OpenAI with store set to false. This setting does not guarantee zero retention by service providers. Hosting infrastructure can process network metadata such as IP addresses. The backend stores usage counts under hashed installation IDs, removes expired buckets on the next valid request and does not log notes. The app stores its random ID locally. Settings can remove a personal key saved by an older version. Avoid submitting private information.

## Code signing policy
The public v1.0.0 installer is unsigned. SignPath approval is pending. Only enable signing after the provider and credentials are configured. Review each build before publishing. The backend runs from the repository root. Configure the Windows build with the public HTTPS origin in app/endpoint.json.
