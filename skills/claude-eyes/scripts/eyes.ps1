<#
claude-eyes: turn a video into timestamped frame sheets that Claude can read (Claude reads images, not video files).

  eyes.ps1 -Video clip.mp4                              overview: 18 frames spread over the whole clip
  eyes.ps1 -Video clip.mp4 -Start 3 -End 5 -Frames 18   zoom: 18 frames inside 3 s .. 5 s
  eyes.ps1 -Video ref.mp4 -Compare mine.mp4             side by side: reference (left) | yours (right)
  eyes.ps1 -Video ref.mp4 -Compare mine.mp4 -CompareStart 2.2 -CompareEnd 11.3   trim yours to just the action
                                                        (-Start/-End trim the reference the same way)

Needs ffmpeg + ffprobe on PATH (Windows: winget install Gyan.FFmpeg, then open a new terminal).
Prints the sheet paths; read them in order. Nothing is uploaded anywhere.
Made by fwjelaa (FWJ STUDIOS).
#>
param(
  [Parameter(Mandatory = $true)][string]$Video,
  [string]$Compare = "",
  [string]$Out = "",
  [int]$Frames = 0,
  [double]$Start = 0,
  [double]$End = 0,
  [double]$CompareStart = 0,
  [double]$CompareEnd = 0,
  [int]$Width = 640
)
$ErrorActionPreference = "Stop"
$inv = [Globalization.CultureInfo]::InvariantCulture

function Find-Tool([string]$name) {
  $c = Get-Command $name -ErrorAction SilentlyContinue
  if (-not $c) {
    Write-Output "MISSING: $name. Install ffmpeg (Windows: winget install Gyan.FFmpeg), open a NEW terminal, try again."
    exit 2
  }
  return $c.Source
}
function Get-Duration([string]$file) {
  $s = (& $script:ffprobe -v error -show_entries format=duration -of csv=p=0 -- $file | Select-Object -First 1)
  if (-not $s) { Write-Output "ERROR: can't read the length of $file (is it a video?)"; exit 3 }
  return [double]::Parse($s.Trim(), $inv)
}
function Format-Num([double]$x) { return $x.ToString("0.###", $inv) }
function Get-FontArg {
  foreach ($f in @("$env:WINDIR\Fonts\arialbd.ttf", "$env:WINDIR\Fonts\arial.ttf", "$env:WINDIR\Fonts\segoeuib.ttf")) {
    if (Test-Path $f) { return "fontfile='" + ($f -replace '\\', '/' -replace ':', '\:') + "':" }
  }
  return ""
}

$ffmpeg = Find-Tool "ffmpeg"
$ffprobe = Find-Tool "ffprobe"
$Video = (Resolve-Path -LiteralPath $Video).Path
$name = [IO.Path]::GetFileNameWithoutExtension($Video)
if (-not $Out) { $Out = Join-Path ([IO.Path]::GetDirectoryName($Video)) ($name + "_eyes") }
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$font = Get-FontArg
$fs = [int][math]::Max(18, $Width / 22)
$box = "fontsize=${fs}:fontcolor=yellow:box=1:boxcolor=black@0.65:boxborderw=6:x=10:y=10"
$height = [int]($Width * 9 / 16)
if ($height % 2) { $height++ }

if ($Compare) {
  # Side by side: frame k of the reference next to frame k of yours, both spread over their full length.
  $Compare = (Resolve-Path -LiteralPath $Compare).Path
  if ($Frames -le 0) { $Frames = 12 }
  # -Start/-End trim the reference, -CompareStart/-CompareEnd trim yours, so both cover just the action.
  $fullA = Get-Duration $Video
  $fullB = Get-Duration $Compare
  if ($End -le 0 -or $End -gt $fullA) { $End = $fullA }
  if ($Start -lt 0 -or $Start -ge $End) { $Start = 0 }
  if ($CompareEnd -le 0 -or $CompareEnd -gt $fullB) { $CompareEnd = $fullB }
  if ($CompareStart -lt 0 -or $CompareStart -ge $CompareEnd) { $CompareStart = 0 }
  $dA = $End - $Start
  $dB = $CompareEnd - $CompareStart
  $fA = Format-Num ($Frames / $dA)
  $fB = Format-Num ($Frames / $dB)
  $fit = "scale=${Width}:${height}:force_original_aspect_ratio=decrease,pad=${Width}:${height}:(ow-iw)/2:(oh-ih)/2"
  # trim keeps exactly $Frames per side; settb=AVTB keeps the renumbered timestamps whole, so pair k meets pair k.
  $graph = "[0:v]fps=$fA,trim=end_frame=$Frames,$fit,drawtext=${font}text='REFERENCE %{pts\:hms}':$box,settb=AVTB,setpts=N/TB[a];" +
           "[1:v]fps=$fB,trim=end_frame=$Frames,$fit,drawtext=${font}text='YOURS %{pts\:hms}':$box,settb=AVTB,setpts=N/TB[b];" +
           "[a][b]hstack=inputs=2,tile=1x3:padding=6:color=white[o]"
  Get-ChildItem -Path $Out -Filter "compare_*.png" -ErrorAction SilentlyContinue | Remove-Item
  & $ffmpeg -hide_banner -loglevel error -y -ss (Format-Num $Start) -t (Format-Num $dA) -i $Video -ss (Format-Num $CompareStart) -t (Format-Num $dB) -i $Compare -filter_complex $graph -map "[o]" -fps_mode vfr (Join-Path $Out "compare_%02d.png")
  if ($LASTEXITCODE -ne 0) { Write-Output "ERROR: ffmpeg failed (exit $LASTEXITCODE)"; exit 4 }
  Write-Output "claude-eyes compare"
  Write-Output ("reference: {0} ({1}-{2} s)   yours: {3} ({4}-{5} s)" -f $Video, (Format-Num $Start), (Format-Num $End), $Compare, (Format-Num $CompareStart), (Format-Num $CompareEnd))
  Write-Output "times in the labels count from the start of each trimmed window"
  Write-Output "$Frames pairs, each row = the same moment (same % of each clip). Read these in order:"
  Get-ChildItem -Path $Out -Filter "compare_*.png" | Sort-Object Name | ForEach-Object { Write-Output $_.FullName }
  exit 0
}

if ($Frames -le 0) { $Frames = 18 }
$dur = Get-Duration $Video
if ($End -le 0 -or $End -gt $dur) { $End = $dur }
if ($Start -lt 0 -or $Start -ge $End) { $Start = 0 }
$win = $End - $Start
$fps = Format-Num ($Frames / $win)
$step = Format-Num ($win / $Frames)
$tag = "sheet"
if ($Start -gt 0 -or $End -lt $dur) { $tag = "zoom_" + (Format-Num $Start).Replace(".", "_") + "s" }
$graph = "fps=$fps,trim=end_frame=$Frames,scale=${Width}:-2,drawtext=${font}text='%{pts\:hms\:" + (Format-Num $Start) + "}':$box,tile=3x3:padding=6:color=white"
Get-ChildItem -Path $Out -Filter "${tag}_*.png" -ErrorAction SilentlyContinue | Remove-Item
& $ffmpeg -hide_banner -loglevel error -y -ss (Format-Num $Start) -t (Format-Num $win) -i $Video -vf $graph -fps_mode vfr (Join-Path $Out "${tag}_%02d.png")
if ($LASTEXITCODE -ne 0) { Write-Output "ERROR: ffmpeg failed (exit $LASTEXITCODE)"; exit 4 }
Write-Output "claude-eyes"
Write-Output ("video: {0} ({1} s)" -f $Video, (Format-Num $dur))
Write-Output ("window: {0}-{1} s, {2} frames, one every {3} s, 9 per sheet, left to right, top to bottom" -f (Format-Num $Start), (Format-Num $End), $Frames, $step)
Write-Output "sheets (read them in order):"
Get-ChildItem -Path $Out -Filter "${tag}_*.png" | Sort-Object Name | ForEach-Object { Write-Output $_.FullName }
