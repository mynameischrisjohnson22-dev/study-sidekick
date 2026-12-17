Extract into Desktop\A BOB\ThemedBuilder so ThemedBuilder and server are siblings.
Use Node.js 24 LTS with npm on Windows. Open PowerShell in ThemedBuilder\app.
Run npm install once. Use npm run dev for preview and close the preview before building.
npm run build produces dist\Study-Sidekick-Setup.exe.
npm run publish:local copies this installer and ThemedBuilder\public\index.html into server\public.
npm run release does both. The first publish backs up the old index in server\index.before-sidekick.html if absent.
Keep all subsequent source edits in ThemedBuilder\app. Increment package.json version for new releases.
No website upload or signing is performed. Distribute the installer only. Each user supplies their own API key.

Custom installer for Windows x64 with .NET Framework 4.8.
Run npm run preview:setup from app to compile a visual demo that does not install.
Run npm run release on Windows to compile the actual installer and update localhost.
Use setup/window.xaml to customize the design. setup/Setup.cs handles the workflow.
The progress bar is an activity estimate until the installer confirms success.
The custom interface uses a silent NSIS backend after the user clicks Install.
Per-user installation only. Windows security prompts and the separate uninstaller retain their system appearance.
Keep several GB free for dependencies, packaging and temporary files.
