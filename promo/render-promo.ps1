<#
.SYNOPSIS
    将片头/片尾、毛玻璃字幕条、4 段实机素材与原创 BGM 合成 1080p60 宣传片成片及 2 张 README 演示 GIF
#>
$ErrorActionPreference = "Stop"

$PromoDir = $PSScriptRoot
$RepoRoot = Split-Path $PromoDir -Parent
$RawDir = Join-Path $PromoDir "raw"
$CardsDir = Join-Path $PromoDir "cards"
$OutDir = Join-Path $PromoDir "output"
$MediaDir = Join-Path $RepoRoot "docs\media"

New-Item -ItemType Directory -Force -Path $OutDir, $MediaDir | Out-Null

$intro = Join-Path $CardsDir "intro.png"
$outro = Join-Path $CardsDir "outro.png"
$cap1 = Join-Path $CardsDir "cap1.png"
$cap2 = Join-Path $CardsDir "cap2.png"
$cap3 = Join-Path $CardsDir "cap3.png"
$cap4 = Join-Path $CardsDir "cap4.png"

$c1 = Join-Path $RawDir "clip1_desktop_reveal.mp4"
$c2 = Join-Path $RawDir "clip2_pet_ghost.mp4"
$c3 = Join-Path $RawDir "clip3_window_typing.mp4"
$c4 = Join-Path $RawDir "clip4_diy_panel.mp4"
$bgm = Join-Path $OutDir "bgm.wav"

foreach ($f in @($intro, $outro, $cap1, $cap2, $cap3, $cap4, $c1, $c2, $c3, $c4, $bgm)) {
    if (-not (Test-Path $f)) { throw "缺少输入素材: $f" }
}

$finalMp4 = Join-Path $OutDir "obsidian-prism-promo-1080p60.mp4"
$gif1 = Join-Path $MediaDir "demo-desktop-reveal.gif"
$gif2 = Join-Path $MediaDir "demo-pet-ghost.gif"

# 1. 使用单一统一时间基 (fps=60, setpts=PTS-STARTPTS) 与 xfade 转场压制 1920x1080 60fps 成片
# 各段有效时长与转场偏移计算：
#   Intro  = 4.0s                           -> xfade@3.4s  (dur=0.6s) => 累积 4.0s - 0.6s = 3.4s
#   Clip1  = 8.0s                           -> xfade@10.8s (dur=0.6s) => 累积 3.4 + 8.0 - 0.6 = 10.8s
#   Clip2  = 6.8s                           -> xfade@17.0s (dur=0.6s) => 累积 10.8 + 6.8 - 0.6 = 17.0s
#   Clip3  = 6.8s                           -> xfade@23.2s (dur=0.6s) => 累积 17.0 + 6.8 - 0.6 = 23.2s
#   Clip4  = 7.0s                           -> xfade@29.6s (dur=0.6s) => 累积 23.2 + 7.0 - 0.6 = 29.6s
#   Outro  = 4.5s                           => 总长约 34.1s
$filterComplex = @(
    "[0:v]scale=1920:1080,fps=60,trim=duration=4.0,setpts=PTS-STARTPTS,format=yuv420p,fade=t=in:st=0:d=0.6[v0]",
    "[1:v]fps=60,trim=start=0.2:duration=8.0,setpts=PTS-STARTPTS,format=rgba[c1r]",
    "[6:v]scale=1920:1080,format=rgba,fade=t=in:st=0.2:d=0.35:alpha=1,fade=t=out:st=7.3:d=0.45:alpha=1[cap1f]",
    "[c1r][cap1f]overlay=0:0:shortest=1,format=yuv420p[v1]",
    "[2:v]fps=60,trim=start=0.3:duration=6.8,setpts=PTS-STARTPTS,format=rgba[c2r]",
    "[7:v]scale=1920:1080,format=rgba,fade=t=in:st=0.2:d=0.35:alpha=1,fade=t=out:st=6.1:d=0.45:alpha=1[cap2f]",
    "[c2r][cap2f]overlay=0:0:shortest=1,format=yuv420p[v2]",
    "[3:v]fps=60,trim=start=0.2:duration=6.8,setpts=PTS-STARTPTS,format=rgba[c3r]",
    "[8:v]scale=1920:1080,format=rgba,fade=t=in:st=0.2:d=0.35:alpha=1,fade=t=out:st=6.1:d=0.45:alpha=1[cap3f]",
    "[c3r][cap3f]overlay=0:0:shortest=1,format=yuv420p[v3]",
    "[4:v]fps=60,trim=start=0.2:duration=7.0,setpts=PTS-STARTPTS,format=rgba[c4r]",
    "[9:v]scale=1920:1080,format=rgba,fade=t=in:st=0.2:d=0.35:alpha=1,fade=t=out:st=6.3:d=0.45:alpha=1[cap4f]",
    "[c4r][cap4f]overlay=0:0:shortest=1,format=yuv420p[v4]",
    "[5:v]scale=1920:1080,fps=60,trim=duration=4.5,setpts=PTS-STARTPTS,format=yuv420p,fade=t=out:st=3.6:d=0.9[v5]",
    "[v0][v1]xfade=transition=fade:duration=0.6:offset=3.4[x01]",
    "[x01][v2]xfade=transition=smoothleft:duration=0.6:offset=10.8[x12]",
    "[x12][v3]xfade=transition=dissolve:duration=0.6:offset=17.0[x23]",
    "[x23][v4]xfade=transition=smoothup:duration=0.6:offset=23.2[x34]",
    "[x34][v5]xfade=transition=fade:duration=0.6:offset=29.6[vout]",
    "[10:a]atrim=0:34.1,afade=t=in:st=0:d=1.0,afade=t=out:st=31.3:d=2.8[aout]"
) -join ";"

Write-Host "开始压制 1080p60 宣传片成片..."
& ffmpeg -y `
  -loop 1 -t 4.0 -i $intro `
  -i $c1 -i $c2 -i $c3 -i $c4 `
  -loop 1 -t 4.5 -i $outro `
  -loop 1 -t 8.0 -i $cap1 `
  -loop 1 -t 6.8 -i $cap2 `
  -loop 1 -t 6.8 -i $cap3 `
  -loop 1 -t 7.0 -i $cap4 `
  -i $bgm `
  -filter_complex $filterComplex `
  -map "[vout]" -map "[aout]" `
  -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p `
  -c:a aac -b:a 192k -movflags +faststart `
  $finalMp4

if ($LASTEXITCODE -ne 0) { throw "FFmpeg 宣传片压制失败: $LASTEXITCODE" }

# 2. 导出 2 张紧凑高清 README 演示 GIF（两阶段 palettegen + paletteuse，确保色彩饱满且文件轻巧）
Write-Host "导出 README 演示动图 GIF..."
& ffmpeg -y -ss 1.2 -t 4.5 -i $c1 -vf "fps=15,scale=840:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=192:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3" $gif1
if ($LASTEXITCODE -ne 0) { throw "GIF1 导出失败" }

& ffmpeg -y -ss 1.4 -t 4.2 -i $c2 -vf "fps=15,scale=840:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=192:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3" $gif2
if ($LASTEXITCODE -ne 0) { throw "GIF2 导出失败" }

Write-Host "PROMO_RENDER_OK: $finalMp4"
Write-Host "GIF1_OK: $gif1 ($([Math]::Round((Get-Item $gif1).Length/1MB,2)) MB)"
Write-Host "GIF2_OK: $gif2 ($([Math]::Round((Get-Item $gif2).Length/1MB,2)) MB)"
