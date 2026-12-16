$ErrorActionPreference = 'Stop'
$ompAgent = Join-Path $HOME '.omp/agent'
$target = Join-Path $HOME '.gemini/GEMINI.md'
$geminiSkills = Join-Path $HOME '.gemini/config/skills'
$eccRoot = if ($env:ECC_ROOT) { $env:ECC_ROOT } else { Join-Path $HOME 'ECC' }
$skillSources = @((Join-Path $HOME '.agents/skills'), (Join-Path $ompAgent 'managed-skills'), (Join-Path $eccRoot 'skills'), (Join-Path $HOME '.local/share/ecc-homunculus/evolved/skills'))
$rolesDir = Join-Path $HOME '.agents/skills/swarm-roles/references'
$roles = @{ worker = 'worker'; researcher = 'researcher'; writer = 'writer'; frontenddev = 'FrontendDev'; backenddev = 'BackendDev' }
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$header = @(
    '# Global rules (mirrored from ~/.omp/agent/RULES.md and subagent-rules.md; applies to Antigravity too)'
    ''
    'Where the text below says OMP, subagent, orchestrator or tool names, map them to the nearest Antigravity equivalent. Section 4 OMP model/config lines only apply inside OMP.'
    ''
) -join "`n"

$rules = [IO.File]::ReadAllText((Join-Path $ompAgent 'RULES.md')).Replace('~/.omp/agent/', "$($ompAgent.Replace('\', '/'))/").TrimEnd("`r", "`n")
$subagent = [IO.File]::ReadAllText((Join-Path $ompAgent 'subagent-rules.md')).TrimEnd("`r", "`n")
$content = "$header`n$rules`n`n$subagent`n"
[IO.File]::WriteAllText($target, $content, $utf8NoBom)
Write-Output "synced $target ($($utf8NoBom.GetByteCount($content)) bytes)"

New-Item -ItemType Directory -Force -Path $rolesDir | Out-Null
foreach ($role in $roles.GetEnumerator()) {
    $source = Join-Path $ompAgent "agents/$($role.Value).md"
    $body = [Text.RegularExpressions.Regex]::Replace([IO.File]::ReadAllText($source), '\A---\r?\n.*?\r?\n---\r?\n', '', 'Singleline').TrimStart("`r", "`n")
    $roleTarget = Join-Path $rolesDir "$($role.Key).md"
    [IO.File]::WriteAllText($roleTarget, $body, $utf8NoBom)
    Write-Output "synced $roleTarget ($($utf8NoBom.GetByteCount($body)) bytes)"
}

New-Item -ItemType Directory -Force -Path $geminiSkills | Out-Null
$visible = @{}
foreach ($skill in (omp skill list --json | ConvertFrom-Json).skills) {
    if (-not $skill.hide) { $visible[$skill.name] = $true }
}
$unlinked = 0
foreach ($link in Get-ChildItem -Directory -Path $geminiSkills | Where-Object { $_.LinkType -eq 'Junction' -and -not $visible.ContainsKey($_.Name) }) {
    $link.Delete()
    $unlinked++
}
$linked = 0
foreach ($skill in Get-ChildItem -Directory -Path $skillSources) {
    if (-not $visible.ContainsKey($skill.Name) -or -not (Test-Path (Join-Path $skill.FullName 'SKILL.md'))) { continue }
    $link = Join-Path $geminiSkills $skill.Name
    if (Test-Path $link) { continue }
    New-Item -ItemType Junction -Path $link -Target $skill.FullName | Out-Null
    $linked++
}
Write-Output "linked $linked, unlinked $unlinked hidden skills in $geminiSkills ($((Get-ChildItem -Directory $geminiSkills).Count) total)"
node (Join-Path $ompAgent 'scripts/skills-index.mjs')
if ($LASTEXITCODE -ne 0) { throw "skills-index.mjs failed with exit $LASTEXITCODE" }

$eccHooks = @{ ecc = (Get-Content -Raw (Join-Path $HOME '.gemini/config/hooks.json') | ConvertFrom-Json).ecc } | ConvertTo-Json -Depth 20
$eccMcp = Get-Content -Raw (Join-Path $HOME '.gemini/config/mcp_config.json')
foreach ($profileConfig in Get-ChildItem -Directory -Path (Join-Path $HOME '.t3/userdata/providers/antigravity/*/config') -ErrorAction SilentlyContinue) {
    [IO.File]::WriteAllText((Join-Path $profileConfig.FullName 'hooks.json'), $eccHooks, $utf8NoBom)
    [IO.File]::WriteAllText((Join-Path $profileConfig.FullName 'mcp_config.json'), $eccMcp, $utf8NoBom)
    Write-Output "synced ECC hooks + MCP into $($profileConfig.FullName)"
}
