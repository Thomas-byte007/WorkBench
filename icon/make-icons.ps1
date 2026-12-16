Add-Type -AssemblyName System.Drawing
$root = 'D:\Project\WorkBench'
$res = "$root\android\app\src\main\res"
$cut = [Drawing.Bitmap]::FromFile("$root\icon\plane-final.png")
# 主体包围盒（已测）
$bx = 234; $by = 386; $bw = 1060; $bh = 728

function New-Gradient([int]$size) {
  $b = New-Object Drawing.Bitmap $size, $size
  $g = [Drawing.Graphics]::FromImage($b)
  $rect = New-Object Drawing.Rectangle 0, 0, $size, $size
  $brush = New-Object Drawing.Drawing2D.LinearGradientBrush $rect, ([Drawing.Color]::FromArgb(0x3F,0x6F,0xFB)), ([Drawing.Color]::FromArgb(0x5E,0xDD,0xF5)), 25.0
  $g.FillRectangle($brush, $rect)
  $g.Dispose(); $brush.Dispose()
  return $b
}

function Draw-Plane($g, [int]$size, [double]$ratio) {
  # ratio：主体宽度占画布的比例
  $tw = [int]($size * $ratio); $th = [int]($tw * $bh / $bw)
  $x = [int](($size - $tw) / 2); $y = [int](($size - $th) / 2)
  $g.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($cut, (New-Object Drawing.Rectangle $x, $y, $tw, $th), (New-Object Drawing.Rectangle $bx, $by, $bw, $bh), [Drawing.GraphicsUnit]::Pixel)
}

# 自适应图标前景：108dp 画布，主体落在中间 72dp 安全区内
$fg = New-Object Drawing.Bitmap 432, 432
$g = [Drawing.Graphics]::FromImage($fg); $g.Clear([Drawing.Color]::Transparent)
Draw-Plane $g 432 0.66
$fg.Save("$res\mipmap-xxxhdpi\ic_launcher_foreground.png", [Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $fg.Dispose()
foreach ($d in 'mdpi','hdpi','xhdpi','xxhdpi') { Remove-Item "$res\mipmap-$d\ic_launcher_foreground.png" -ErrorAction SilentlyContinue }

# 传统图标（旧系统 / 部分桌面）
foreach ($pair in @(@(48,'mdpi'),@(72,'hdpi'),@(96,'xhdpi'),@(144,'xxhdpi'),@(192,'xxxhdpi'))) {
  $size = $pair[0]; $den = $pair[1]
  $b = New-Gradient $size
  $g = [Drawing.Graphics]::FromImage($b)
  Draw-Plane $g $size 0.84
  $g.Dispose()
  $b.Save("$res\mipmap-$den\ic_launcher.png", [Drawing.Imaging.ImageFormat]::Png)
  $b.Save("$res\mipmap-$den\ic_launcher_round.png", [Drawing.Imaging.ImageFormat]::Png)
  $b.Dispose()
}

# 启动图
$old = [Drawing.Image]::FromFile("$res\drawable\splash.png"); $sw = $old.Width; $sh = $old.Height; $old.Dispose()
$b = New-Object Drawing.Bitmap $sw, $sh
$g = [Drawing.Graphics]::FromImage($b)
$rect = New-Object Drawing.Rectangle 0, 0, $sw, $sh
$brush = New-Object Drawing.Drawing2D.LinearGradientBrush $rect, ([Drawing.Color]::FromArgb(0x3F,0x6F,0xFB)), ([Drawing.Color]::FromArgb(0x5E,0xDD,0xF5)), 25.0
$g.FillRectangle($brush, $rect)
$side = [int]([Math]::Min($sw, $sh) * 0.32)
$tw = $side; $th = [int]($side * $bh / $bw)
$x = [int](($sw - $tw) / 2); $y = [int](($sh - $th) / 2)
$g.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.DrawImage($cut, (New-Object Drawing.Rectangle $x, $y, $tw, $th), (New-Object Drawing.Rectangle $bx, $by, $bw, $bh), [Drawing.GraphicsUnit]::Pixel)
$g.Dispose(); $b.Save("$res\drawable\splash.png", [Drawing.Imaging.ImageFormat]::Png); $b.Dispose()
"generated, splash ${sw}x${sh}"
