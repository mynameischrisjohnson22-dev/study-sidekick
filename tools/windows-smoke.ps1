$ErrorActionPreference='Stop'
$setup=(Resolve-Path 'app/dist/Study-Sidekick-Setup.exe').Path
$dest=Join-Path $env:RUNNER_TEMP 'Sidekick Smoke Test'
$installed=Join-Path $dest 'Study Sidekick.exe'
$pkg=Join-Path $dest 'resources/app/package.json'
$fixture=Join-Path $dest 'resources/app'
# Exercise the upgrade mode against a disposable installation layout only.
New-Item -ItemType Directory -Force -Path $fixture | Out-Null
Copy-Item "$env:WINDIR\System32\where.exe" $installed
Set-Content -LiteralPath $pkg -Value '{"name":"study-sidekick","version":"1.1.2"}'
$parent=Start-Process -FilePath "$env:WINDIR\System32\cmd.exe" -ArgumentList '/d /c exit 0' -PassThru -Wait
$proc=Start-Process -FilePath $setup -ArgumentList ('--sidekick-update '+$parent.Id+' "'+$dest+'" exit') -PassThru
if (!$proc.WaitForExit(120000)) { $proc.Kill(); throw 'Update test timed out' }
if ($proc.ExitCode -ne 0) { throw 'Setup failed' }
if ((Get-Content $pkg -Raw|ConvertFrom-Json).version -ne (Get-Content app/package.json -Raw|ConvertFrom-Json).version) {throw 'Wrong installed version'}
foreach ($file in @('updater.cjs','service.json','update-public.pem')) {
 if (!(Test-Path (Join-Path $fixture $file))) {throw "Missing $file"}
}
if ((Get-FileHash (Join-Path $fixture 'update-public.pem')).Hash -ne (Get-FileHash app/update-public.pem).Hash){throw 'Update trust key changed'}
