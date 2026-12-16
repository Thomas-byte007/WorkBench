$src = @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
public static class Matte {
  // 背景：逐行用左右边缘的平均色线性插值（边缘区域没有主体）
  public static void Run(string input, string output) {
    using (var bmp = new Bitmap(input)) {
      int w = bmp.Width, h = bmp.Height;
      var data = bmp.LockBits(new Rectangle(0,0,w,h), ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
      int stride = data.Stride; int len = stride * h;
      var buf = new byte[len];
      Marshal.Copy(data.Scan0, buf, 0, len);
      var bg = new double[h * 3 * 2];
      for (int y = 0; y < h; y++) {
        double lr=0,lg=0,lb=0,rr=0,rg=0,rb=0; int n=0;
        for (int x = 0; x < 180; x++) { int i = y*stride + x*4; lb+=buf[i]; lg+=buf[i+1]; lr+=buf[i+2]; n++; }
        lr/=n; lg/=n; lb/=n;
        rr=rg=rb=0; n=0;
        for (int x = w-180; x < w; x++) { int i = y*stride + x*4; rb+=buf[i]; rg+=buf[i+1]; rr+=buf[i+2]; n++; }
        rr/=n; rg/=n; rb/=n;
        bg[y*3]=lr; bg[y*3+1]=lg; bg[y*3+2]=lb;
        bg[(y+h)*3]=rr; bg[(y+h)*3+1]=rg; bg[(y+h)*3+2]=rb;
      }
      for (int y = 0; y < h; y++) {
        double t;
        for (int x = 0; x < w; x++) {
          t = (double)x / (w-1);
          double br = bg[y*3]*(1-t) + bg[(y+h)*3]*t;
          double bgg = bg[y*3+1]*(1-t) + bg[(y+h)*3+1]*t;
          double bb = bg[y*3+2]*(1-t) + bg[(y+h)*3+2]*t;
          int i = y*stride + x*4;
          double b = buf[i], g = buf[i+1], r = buf[i+2];
          double d = Math.Max(Math.Abs(r-br), Math.Max(Math.Abs(g-bgg), Math.Abs(b-bb)));
          double bright = (r + g + b - 570) / 60.0; if (bright < 0) bright = 0; if (bright > 1) bright = 1;
          double a = (d - 30) / 40.0; if (a < 0) a = 0; if (a > 1) a = 1; a = a * bright; if (a < 0.15) a = 0;
          a = a*a*(3-2*a); // smooth
          if (a < 0.02) { buf[i+3] = 0; continue; }
          if (a > 0.98) { buf[i+3] = 255; continue; }
          double af = a;
          double fr = (r - br*(1-af))/af, fg = (g - bgg*(1-af))/af, fb = (b - bb*(1-af))/af;
          buf[i]   = (byte)Math.Max(0, Math.Min(255, fb));
          buf[i+1] = (byte)Math.Max(0, Math.Min(255, fg));
          buf[i+2] = (byte)Math.Max(0, Math.Min(255, fr));
          buf[i+3] = (byte)Math.Round(af*255);
        }
      }
      bmp.UnlockBits(data);
      using (var o = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
        var od = o.LockBits(new Rectangle(0,0,w,h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
        Marshal.Copy(buf, 0, od.Scan0, len); o.UnlockBits(od);
        o.Save(output, ImageFormat.Png);
      }
    }
  }
}
"@
Add-Type -AssemblyName System.Drawing.Common -ErrorAction SilentlyContinue
Add-Type -TypeDefinition $src -ReferencedAssemblies System.Drawing.Common, System.Drawing.Primitives, System.Runtime.InteropServices, System.Private.Windows.GdiPlus, System.Private.Windows.Core
[Matte]::Run('D:\Project\WorkBench\icon\plane-full.png', 'D:\Project\WorkBench\icon\plane-bright.png')
$merge = @"
using System; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices;
public static class Merge {
  public static void Run(string a, string b, string o) {
    using (var A = new Bitmap(a)) using (var B = new Bitmap(b)) {
      int w = A.Width, h = A.Height;
      var da = A.LockBits(new Rectangle(0,0,w,h), ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
      var db = B.LockBits(new Rectangle(0,0,w,h), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      int len = da.Stride * h;
      var ba = new byte[len]; var bb = new byte[len];
      Marshal.Copy(da.Scan0, ba, 0, len); Marshal.Copy(db.Scan0, bb, 0, len);
      for (int i = 0; i < len; i += 4) {
        int px = (i / 4) % A.Width; int py = (i / 4) / A.Width; if (px > 1050 && py > 1120) continue;
          if (bb[i+3] > ba[i+3]) { ba[i]=bb[i]; ba[i+1]=bb[i+1]; ba[i+2]=bb[i+2]; ba[i+3]=bb[i+3]; }
      }
      Marshal.Copy(ba, 0, da.Scan0, len); A.UnlockBits(da); B.UnlockBits(db);
      A.Save(o, ImageFormat.Png);
    }
  }
}
"@
Add-Type -TypeDefinition $merge -ReferencedAssemblies System.Drawing.Common, System.Drawing.Primitives, System.Runtime.InteropServices, System.Private.Windows.GdiPlus, System.Private.Windows.Core
[Merge]::Run('D:\Project\WorkBench\icon\plane-cut.png', 'D:\Project\WorkBench\icon\plane-bright.png', 'D:\Project\WorkBench\icon\plane-final.png')