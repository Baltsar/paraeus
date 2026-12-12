#!/bin/zsh
# halftone.sh in.png out.png step  -> cream square dots on transparent, cropped to 900x1600.
# Frames between the ends get a band of loose grain that moves down the body, as in the reference.
in=$1; out=$2; s=$3
tmp=$(mktemp -d)
magick "$in" -crop 900x1600+0+140 +repage -background black -alpha remove -colorspace Gray -level 22%,96%,0.78 $tmp/g.png
magick $tmp/g.png -filter box -resize 50% -ordered-dither h6x6o -filter point -resize 200% $tmp/b.png
t=$(python3 -c "import math;print(round(math.sin(math.pi*$s/12),4))")
if [ "$t" = "0.0" ] || [ "$s" = "0" ] || [ "$s" = "12" ]; then
  cp $tmp/b.png $tmp/r.png
else
  cy=$(python3 -c "print(int(1600*(0.16+0.42*$s/12)))")
  hh=$(python3 -c "print(int(1600*0.11*$t))")
  magick $tmp/g.png -evaluate multiply 0.9 -random-threshold 0x100% $tmp/n.png
  magick -size 900x1600 xc:black -fill white -draw "rectangle 0,$((cy-hh)) 899,$((cy+hh))" -blur 0x$((hh/2+8)) $tmp/m0.png
  magick -size 900x1600 xc:gray50 +noise Random -colorspace Gray $tmp/rnd.png
  magick $tmp/m0.png $tmp/rnd.png -compose Minus_Src -composite -threshold 1% $tmp/m.png
  magick $tmp/b.png $tmp/n.png $tmp/m.png -composite $tmp/r.png
fi
magick $tmp/r.png -alpha copy -channel RGB -fill '#f7f7f2' -colorize 100 +channel -strip -define png:color-type=6 "$out"
rm -rf $tmp
