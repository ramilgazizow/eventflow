param(
  [ValidateSet('planner', 'grid', 'notebook')][string]$Design = 'planner',
  [string]$SourcePath
)

# Produce browser and home screen sizes from the square brand artwork.
Add-Type -AssemblyName System.Drawing
$iconsDir = Join-Path $PSScriptRoot '../public/icons'
[void][System.IO.Directory]::CreateDirectory($iconsDir)
if (-not $SourcePath) { $SourcePath = Join-Path $PSScriptRoot "../assets/app-icon/$Design.png" }
$source = [System.Drawing.Bitmap]::new((Resolve-Path -LiteralPath $SourcePath).Path)
$prefix = if ($Design -eq 'planner') { '' } else { "$Design-" }

function Write-AppIcon([string]$name, [int]$size) {
  $output = [System.Drawing.Bitmap]::new($size, $size, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $context = [System.Drawing.Graphics]::FromImage($output)
  $attributes = [System.Drawing.Imaging.ImageAttributes]::new()
  try {
    $context.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $context.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $context.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $attributes.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)
    $destination = [System.Drawing.Rectangle]::new(0, 0, $size, $size)
    # Keep the artwork full bleed. The system masks the outer corners.
    $context.DrawImage($source, $destination, 0, 0, $source.Width, $source.Height,
      [System.Drawing.GraphicsUnit]::Pixel, $attributes)
    $output.Save((Join-Path $iconsDir ($prefix + $name)), [System.Drawing.Imaging.ImageFormat]::Png)
  } finally {
    $attributes.Dispose()
    $context.Dispose()
    $output.Dispose()
  }
}

try {
  if ($source.Width -ne $source.Height) { throw 'Provide square icon artwork.' }
  Write-AppIcon 'favicon-32.png' 32
  Write-AppIcon 'favicon-48.png' 48
  Write-AppIcon 'app-192.png' 192
  Write-AppIcon 'app-512.png' 512
  Write-AppIcon 'apple-touch-icon.png' 180
  if ($Design -eq 'planner') {
    # Earlier installs may still reference this URL in an older manifest.
    Copy-Item -LiteralPath (Join-Path $iconsDir 'app-512.png') -Destination (Join-Path $iconsDir 'app-maskable-512.png')
  }
} finally {
  $source.Dispose()
}
