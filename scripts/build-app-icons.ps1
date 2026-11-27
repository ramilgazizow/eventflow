# Raster counterparts of public/icons/app.svg, using Windows' built-in GDI+.
# The CalendarDays shape is from lucide-react (ISC; public/icons/LICENSE-lucide.txt).
Add-Type -AssemblyName System.Drawing
$iconsDir = Join-Path $PSScriptRoot '../public/icons'
[void][System.IO.Directory]::CreateDirectory($iconsDir)
$bitmap = [System.Drawing.Bitmap]::new(2048,2048)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#e2ff54'))
$graphics.ScaleTransform(4,4)
$pen = [System.Drawing.Pen]::new([System.Drawing.ColorTranslator]::FromHtml('#0f0f0f'),(320/24*2))
$pen.StartCap = $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
function Coord([double]$value){return [single](96+$value*320/24)}
function Stroke([double]$x1,[double]$y1,[double]$x2,[double]$y2){
  $graphics.DrawLine($pen,(Coord $x1),(Coord $y1),(Coord $x2),(Coord $y2))
}
$shape = [System.Drawing.Drawing2D.GraphicsPath]::new()
$radius = [single](2*320/24)
$diameter = 2*$radius
$x = Coord 3; $y = Coord 4; $width = [single](18*320/24)
$shape.AddArc($x,$y,$diameter,$diameter,180,90)
$shape.AddArc(($x+$width-$diameter),$y,$diameter,$diameter,270,90)
$shape.AddArc(($x+$width-$diameter),($y+$width-$diameter),$diameter,$diameter,0,90)
$shape.AddArc($x,($y+$width-$diameter),$diameter,$diameter,90,90)
$shape.CloseFigure()
$graphics.DrawPath($pen,$shape)
Stroke 8 2 8 6
Stroke 16 2 16 6
Stroke 3 10 21 10
foreach($row in @(14,18)){foreach($column in @(8,12,16)){Stroke $column $row ($column+0.01) $row}}
$shape.Dispose(); $pen.Dispose(); $graphics.Dispose()
foreach($size in @(32,180,192,512)){
  $output = [System.Drawing.Bitmap]::new($size,$size,[System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $context = [System.Drawing.Graphics]::FromImage($output)
  $context.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $context.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $context.Clear([System.Drawing.ColorTranslator]::FromHtml('#e2ff54'))
  $context.DrawImage($bitmap,[System.Drawing.Rectangle]::new(0,0,$size,$size))
  $name = if($size -eq 180){'apple-touch-icon.png'}elseif($size -eq 32){'favicon-32.png'}else{"app-$size.png"}
  $output.Save((Join-Path $iconsDir $name),[System.Drawing.Imaging.ImageFormat]::Png)
  $context.Dispose(); $output.Dispose()
}
$bitmap.Dispose()
