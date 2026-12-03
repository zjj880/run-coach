# 桌面图标维护：只保留最新版「交我跑」快捷方式，删除旧版本图标/文件夹。
# 用法：pwsh -File scripts/desktop-icon.ps1 -ExePath "D:\...\RunCoach.exe" [-AppName 交我跑]
param(
  [Parameter(Mandatory = $true)][string]$ExePath,
  [string]$AppName = '交我跑'
)

$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $ExePath)) { throw "找不到可执行文件：$ExePath" }

$desktop = [Environment]::GetFolderPath('Desktop')
$exe = (Resolve-Path -LiteralPath $ExePath).Path
$workdir = Split-Path -Parent $exe
$icon = Join-Path $workdir 'app.ico'
if (-not (Test-Path -LiteralPath $icon)) { $icon = $exe }

Write-Host "桌面目录：$desktop"
Write-Host "最新版程序：$exe"

# 删除旧的「交我跑」图标/文件夹（保留正在指向的目标）
Get-ChildItem -LiteralPath $desktop -Force | Where-Object {
  $_.Name -match '^(交我跑|Jiaowopao|RunCoach)' -and
  -not ($_.PSIsContainer -and ($exe.StartsWith($_.FullName + [IO.Path]::DirectorySeparatorChar)))
} | ForEach-Object {
  try {
    Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction Stop
    Write-Host "  已删除旧图标：$($_.Name)"
  } catch {
    Write-Host "  跳过（被占用）：$($_.Name)"
  }
}

# 创建唯一的最新版快捷方式
$lnk = Join-Path $desktop ($AppName + '.lnk')
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($lnk)
$shortcut.TargetPath = $exe
$shortcut.WorkingDirectory = $workdir
$shortcut.IconLocation = $icon + ',0'
$shortcut.Description = $AppName + '（最新版）'
$shortcut.Save()
Write-Host "已创建快捷方式：$lnk"
