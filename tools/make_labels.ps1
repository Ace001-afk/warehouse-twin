# Print graphics: a 2048 atlas, 4x4 cells. Row 0 shipping labels, row 1 carton prints, row 2 rack/aisle signs, row 3 hazard, holes, floor line.
Add-Type -AssemblyName System.Drawing
$S=2048; $C=512; $b=New-Object Drawing.Bitmap $S,$S; $g=[Drawing.Graphics]::FromImage($b); $g.SmoothingMode='AntiAlias'; $g.TextRenderingHint='AntiAlias'
$g.Clear([Drawing.Color]::FromArgb(196,158,112)); $r=New-Object Random 5
function Br($h){ New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml($h)) }
function Txt($t,$x,$y,$sz,$c='#151515',$st='Bold'){ $f=New-Object Drawing.Font 'Arial',$sz,([Drawing.FontStyle]$st),([Drawing.GraphicsUnit]::Pixel); $g.DrawString($t,$f,(Br $c),$x,$y); $f.Dispose() }
function Bars($x,$y,$w,$h){ $p=$x; while($p -lt $x+$w){ $k=$r.Next(2,9); $g.FillRectangle((Br '#101010'),$p,$y,[math]::Min($k,$x+$w-$p),$h); $p+=$k+$r.Next(2,8) } }
$to=@('LISBON','LYON','VIENNA','OSLO'); $cd=@('LIS 02','LYS 07','VIE 11','OSL 04')
for($i=0;$i -lt 4;$i++){ $x=$i*$C; $g.FillRectangle((Br '#f1efe9'),$x,0,$C,$C); $g.DrawRectangle((New-Object Drawing.Pen ([Drawing.Color]::Black),5),$x+14,14,$C-28,$C-28)
 Txt 'HALDEN LOGISTICS' ($x+30) 28 30; Txt $to[$i] ($x+28) 72 76; Txt $cd[$i] ($x+30) 158 54; $g.FillRectangle((Br '#101010'),$x+14,226,$C-28,5); Bars ($x+40) 250 430 150; Txt "HN-48$($r.Next(100,999))  $($r.Next(3,18)).$($r.Next(0,9)) KG" ($x+40) 412 38 }
# carton prints on kraft (transparent colour handled by multiply in material)
for($i=0;$i -lt 4;$i++){ $g.CompositingMode='SourceCopy'; $g.FillRectangle((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(0,42,32,24))),$i*$C,$C,$C,$C); $g.CompositingMode='SourceOver' }
$k='#2a2018'; $pen=New-Object Drawing.Pen ([Drawing.ColorTranslator]::FromHtml($k)),16
foreach($o in 60,290){ $pts=[Drawing.PointF[]]@((New-Object Drawing.PointF ($o+80),($C+90)),(New-Object Drawing.PointF ($o+150),($C+190)),(New-Object Drawing.PointF ($o+10),($C+190))); $g.FillPolygon((Br $k),$pts); $g.FillRectangle((Br $k),$o+55,$C+180,50,170) }; $g.FillRectangle((Br $k),50,$C+375,410,18); Txt 'THIS WAY UP' 72 ($C+405) 56 $k
Txt 'FRAGILE' ($C+36) ($C+75) 88 $k; $g.DrawRectangle($pen,$C+40,$C+200,430,230); Txt 'HANDLE' ($C+100) ($C+215) 76 $k; Txt 'WITH CARE' ($C+66) ($C+320) 60 $k
Txt 'HALDEN' ($C*2+24) ($C+140) 98 $k; $g.FillRectangle((Br $k),$C*2+34,$C+265,440,14); Txt 'home goods' ($C*2+80) ($C+290) 66 $k 'Regular'
Txt 'QTY  24' ($C*3+50) ($C+80) 84 $k; Txt 'SKU 7714-A' ($C*3+50) ($C+190) 66 $k; Bars ($C*3+55) ($C+290) 390 120
# signs
$g.FillRectangle((Br '#0f3f8c'),0,$C*2,$C,$C); Txt '03' 8 ($C*2+50) 370 '#ffffff'
$g.FillRectangle((Br '#f4f4f0'),$C,$C*2,$C,$C); $g.FillRectangle((Br '#f0a000'),$C,$C*2,$C,110); Txt 'MAX LOAD' ($C+60) ($C*2+18) 68; Txt '1000 kg' ($C+40) ($C*2+140) 110; Txt 'per pallet' ($C+110) ($C*2+260) 60 '#151515' 'Regular'; Txt '3000 kg per level' ($C+30) ($C*2+380) 52
for($i=0;$i -lt 8;$i++){ $x=$C*2+($i%2)*256; $y=$C*2+[math]::Floor($i/2)*128; $g.FillRectangle((Br '#f6f6f2'),$x,$y,256,128); Bars ($x+12) ($y+10) 230 62; Txt "C-$('{0:00}' -f ($i+1))-$($i%4+1)" ($x+30) ($y+74) 48 }
$g.FillRectangle((Br '#0f3f8c'),$C*3,$C*2,$C,$C); Txt 'DOCK' ($C*3+60) ($C*2+20) 130 '#ffffff'; Txt '2' ($C*3+130) ($C*2+130) 340 '#ffffff'
for($i=1;$i -lt 4;$i++){ $g.FillRectangle((Br '#0f3f8c'),$C*$i,$C*3,$C,$C); Txt 'DOCK' ($C*$i+55) ($C*3+20) 120 '#ffffff'; Txt "$i" ($C*$i+130) ($C*3+130) 340 '#ffffff' }
# hazard stripes, upright holes, worn yellow line, dark steel
$g.SetClip((New-Object Drawing.Rectangle 0,($C*3),$C,$C)); $g.FillRectangle((Br '#e8b100'),0,$C*3,$C,$C); for($i=-4;$i -lt 8;$i++){ $x=$i*128; $g.FillPolygon((Br '#161616'),[Drawing.PointF[]]@((New-Object Drawing.PointF $x,($C*4)),(New-Object Drawing.PointF ($x+64),($C*4)),(New-Object Drawing.PointF ($x+576),($C*3)),(New-Object Drawing.PointF ($x+512),($C*3)))) }; $g.ResetClip()
$b.Save("$PWD\assets_src\atlas.png")
# upright perforation tile (100 mm wide x 50 mm pitch)
$h=New-Object Drawing.Bitmap 512,256; $q=[Drawing.Graphics]::FromImage($h); $q.SmoothingMode='AntiAlias'; $q.Clear('White'); foreach($x in 120,330){ $q.FillEllipse([Drawing.Brushes]::Black,$x,50,66,66); $q.FillPolygon([Drawing.Brushes]::Black,[Drawing.PointF[]]@((New-Object Drawing.PointF ($x+3),95),(New-Object Drawing.PointF ($x+63),95),(New-Object Drawing.PointF ($x+46),185),(New-Object Drawing.PointF ($x+20),185))) }; $h.Save("$PWD\assets_src\holes.png")
