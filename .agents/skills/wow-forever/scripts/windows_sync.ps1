# Per-user watcher. A task only runs while this user is logged on.
param(
    [ValidateSet('install','uninstall','status','watch')][string]$Mode = 'status',
    [Parameter(Mandatory)][string]$Python,
    [Parameter(Mandatory)][string]$Root
)
$ErrorActionPreference = 'Stop'
$task = 'WowForeverOwnerSync'
$config = Join-Path $HOME '.config\wow-forever'
$log = Join-Path $config 'autosync.log'
$script = Join-Path $PSScriptRoot 'owner_sync.py'
$game = if (Test-Path -LiteralPath (Join-Path $Root '_forever_')) { Join-Path $Root '_forever_' } else { $Root }
$accounts = Join-Path $game 'WTF\Account'
if ($Mode -ne 'watch') {
    $installed = Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue
    if ($Mode -eq 'status') {
        if ($installed) {
            Write-Output "$task $($installed.State)"
            if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log -Tail 4 | ForEach-Object { Write-Output $_ } }
        } else { Write-Output 'Not installed' }
        exit 0
    }
    if ($installed) {
        $owned = $installed.Actions.Arguments -like "*$PSCommandPath*"
        if (!$owned) { throw 'Task name already in use' }
        Stop-ScheduledTask -TaskName $task
    }
    if ($Mode -eq 'uninstall') {
        if ($installed) { Unregister-ScheduledTask -TaskName $task -Confirm:$false }
        exit 0
    }
    if (!(Test-Path -LiteralPath $accounts)) { throw 'No WoW account folder' }
    if (!$env:WOW_FOREVER_OWNER_PUSH_TOKEN -and !(Test-Path -LiteralPath (Join-Path $config 'owner-win.xml'))) {
        throw 'Missing sync credential'
    }
    $account = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    $arguments = '-WindowStyle Hidden -NoProfile -NonInteractive -File "{0}" -Mode watch -Python "{1}" -Root "{2}"' -f $PSCommandPath,$Python,$Root
    $action = New-ScheduledTaskAction -Execute (Join-Path $PSHOME 'powershell.exe') -Argument $arguments
    $settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User $account
    $principal = New-ScheduledTaskPrincipal -UserId $account -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $task -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
    Start-ScheduledTask -TaskName $task
    Write-Output 'Installed WowForeverOwnerSync'
    exit 0
}
function Get-ForeverSaveStamp {
    $names = @('Syndicator.lua','ForeverLevelingBiS.lua','ForeverAH.lua','Auctionator.lua','DungeonsForever.lua')
    $latest = Get-ChildItem -Path "$accounts\*\SavedVariables\*.lua" -File -ErrorAction SilentlyContinue |
        Where-Object { $names -contains $_.Name } | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
    if ($latest) { return $latest.LastWriteTimeUtc.Ticks }
    return 0
}
function Write-ForeverEvent([string]$Message) {
    if ((Test-Path -LiteralPath $log) -and (Get-Item -LiteralPath $log).Length -gt 131072) {
        Set-Content -LiteralPath $log -Value '' -Encoding utf8
    }
    Add-Content -LiteralPath $log -Value "$(Get-Date -Format o) $Message" -Encoding utf8
}
$env:PYTHONIOENCODING = 'utf-8'
$lastFile = Join-Path $config 'autosync.stamp'
$sent = if (Test-Path -LiteralPath $lastFile) { [long](Get-Content -LiteralPath $lastFile -Raw) } else { 0 }
$next = [DateTime]::UtcNow
Write-ForeverEvent 'watching'
while ($true) {
    $stamp = Get-ForeverSaveStamp
    $now = [DateTime]::UtcNow
    if ($stamp -gt $sent -and $stamp -lt $now.AddSeconds(-20).Ticks -and $now -ge $next) {
        $ErrorActionPreference = 'Continue'
        & $Python $script push --fast --root $Root *> $null
        $result = $LASTEXITCODE
        $ErrorActionPreference = 'Stop'
        if ($result -eq 0) {
            $sent = $stamp
            Set-Content -LiteralPath $lastFile -Value $sent -Encoding ascii
            Write-ForeverEvent 'synced'
        } else { Write-ForeverEvent "retry, exit=$result" }
        $next = [DateTime]::UtcNow.AddSeconds(60)
    }
    Start-Sleep -Seconds 8
}
