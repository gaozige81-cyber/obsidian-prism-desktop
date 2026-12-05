<#
.SYNOPSIS
    使用 System.Drawing 离屏绘制 1920x1080 高清黑曜石发光片头卡、片尾卡及透明底毛玻璃字幕条
.DESCRIPTION
    生成内容输出至 promo\cards\ ：
    - intro.png : 4 秒黑曜石棱镜片头主视觉卡
    - outro.png : 4.5 秒开源致谢收尾卡
    - cap1.png ~ cap4.png : 左上角透明底毛玻璃实时解说字幕条（刻意避开底部宠物与右侧液位瓶）
#>
$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing

$PromoDir = $PSScriptRoot
$CardsDir = Join-Path $PromoDir "cards"
New-Item -ItemType Directory -Force -Path $CardsDir | Out-Null

# 采用 Inline C# 5.0 辅助类完成高抗锯齿文本、圆角路径与多层次霓虹辉光渲染
$csSource = @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;

namespace PromoCardGen
{
    public static class Renderer
    {
        private static GraphicsPath RoundRect(RectangleF r, float rad)
        {
            float d = rad * 2f;
            GraphicsPath p = new GraphicsPath();
            p.AddArc(r.X, r.Y, d, d, 180, 90);
            p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
            p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
            p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
            p.CloseFigure();
            return p;
        }

        private static void DrawObsidianBackdrop(Graphics g, int w, int h)
        {
            g.Clear(Color.FromArgb(255, 5, 7, 13));

            // 左侧靛蓝极光光晕
            using (GraphicsPath gp = new GraphicsPath())
            {
                gp.AddEllipse(w * -0.10f, h * -0.15f, w * 0.72f, h * 0.85f);
                using (PathGradientBrush pgb = new PathGradientBrush(gp))
                {
                    pgb.CenterColor = Color.FromArgb(118, 124, 92, 255);
                    pgb.SurroundColors = new Color[] { Color.FromArgb(0, 5, 7, 13) };
                    g.FillPath(pgb, gp);
                }
            }

            // 右侧青色极光光晕
            using (GraphicsPath gp = new GraphicsPath())
            {
                gp.AddEllipse(w * 0.42f, h * 0.25f, w * 0.70f, h * 0.82f);
                using (PathGradientBrush pgb = new PathGradientBrush(gp))
                {
                    pgb.CenterColor = Color.FromArgb(95, 34, 211, 238);
                    pgb.SurroundColors = new Color[] { Color.FromArgb(0, 5, 7, 13) };
                    g.FillPath(pgb, gp);
                }
            }

            // 中下霓虹粉紫暗涌
            using (GraphicsPath gp = new GraphicsPath())
            {
                gp.AddEllipse(w * 0.24f, h * 0.45f, w * 0.56f, h * 0.65f);
                using (PathGradientBrush pgb = new PathGradientBrush(gp))
                {
                    pgb.CenterColor = Color.FromArgb(62, 244, 114, 182);
                    pgb.SurroundColors = new Color[] { Color.FromArgb(0, 5, 7, 13) };
                    g.FillPath(pgb, gp);
                }
            }

            // 细微矩阵网格纹增加科技深度
            using (Pen gridPen = new Pen(Color.FromArgb(14, 255, 255, 255), 1f))
            {
                for (int x = 0; x < w; x += 64) g.DrawLine(gridPen, x, 0, x, h);
                for (int y = 0; y < h; y += 64) g.DrawLine(gridPen, 0, y, w, y);
            }

            // 居中柔和棱镜边框
            RectangleF frameR = new RectangleF(48, 48, w - 96, h - 96);
            using (GraphicsPath fp = RoundRect(frameR, 24f))
            using (LinearGradientBrush lb = new LinearGradientBrush(frameR, Color.FromArgb(140, 34, 211, 238), Color.FromArgb(140, 124, 92, 255), 35f))
            using (Pen fpPen = new Pen(lb, 2.2f))
            {
                g.DrawPath(fpPen, fp);
            }
        }

        private static void DrawPrismEmblem(Graphics g, float cx, float cy, float size)
        {
            PointF[] hex = new PointF[6];
            for (int i = 0; i < 6; i++)
            {
                double ang = (Math.PI / 3.0) * i - Math.PI / 2.0;
                hex[i] = new PointF(cx + (float)(Math.Cos(ang) * size), cy + (float)(Math.Sin(ang) * size));
            }

            // 外层青紫发光晕
            using (GraphicsPath glowGp = new GraphicsPath())
            {
                glowGp.AddEllipse(cx - size * 1.6f, cy - size * 1.6f, size * 3.2f, size * 3.2f);
                using (PathGradientBrush pgb = new PathGradientBrush(glowGp))
                {
                    pgb.CenterColor = Color.FromArgb(135, 124, 92, 255);
                    pgb.SurroundColors = new Color[] { Color.FromArgb(0, 0, 0, 0) };
                    g.FillPath(pgb, glowGp);
                }
            }

            using (GraphicsPath hp = new GraphicsPath())
            {
                hp.AddPolygon(hex);
                using (LinearGradientBrush fill = new LinearGradientBrush(
                    new PointF(cx - size, cy - size),
                    new PointF(cx + size, cy + size),
                    Color.FromArgb(220, 34, 211, 238),
                    Color.FromArgb(230, 124, 92, 255)))
                {
                    g.FillPath(fill, hp);
                }
                using (Pen p = new Pen(Color.FromArgb(230, 255, 255, 255), 3f))
                {
                    g.DrawPath(p, hp);
                    g.DrawLine(p, new PointF(cx, cy), hex[0]);
                    g.DrawLine(p, new PointF(cx, cy), hex[2]);
                    g.DrawLine(p, new PointF(cx, cy), hex[4]);
                }
            }
        }

        public static void GenerateIntro(string outPath)
        {
            int w = 1920, h = 1080;
            using (Bitmap bmp = new Bitmap(w, h, System.Drawing.Imaging.PixelFormat.Format32bppArgb))
            using (Graphics g = Graphics.FromImage(bmp))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;

                DrawObsidianBackdrop(g, w, h);
                DrawPrismEmblem(g, w / 2f, 278f, 64f);

                StringFormat sf = new StringFormat();
                sf.Alignment = StringAlignment.Center;
                sf.LineAlignment = StringAlignment.Center;

                using (Font fTitle = new Font("Microsoft YaHei UI", 64f, FontStyle.Bold, GraphicsUnit.Pixel))
                using (LinearGradientBrush tBrush = new LinearGradientBrush(
                    new RectangleF(0, 370, w, 120),
                    Color.FromArgb(255, 255, 255, 255),
                    Color.FromArgb(255, 165, 243, 252),
                    0f))
                {
                    g.DrawString("Obsidian Prism Desktop", fTitle, tBrush, new RectangleF(0, 382, w, 110), sf);
                }

                using (Font fSub = new Font("Microsoft YaHei UI", 36f, FontStyle.Bold, GraphicsUnit.Pixel))
                using (SolidBrush sBrush = new SolidBrush(Color.FromArgb(238, 226, 232, 240)))
                {
                    g.DrawString("把黑曜石棱镜光影，装进整个 Windows", fSub, sBrush, new RectangleF(0, 505, w, 68), sf);
                }

                string[] pills = new string[] { "桌面图标下置光带", "四宠遇按键自动点穿", "300Hz 全应用流光框", "浏览器全站真毛玻璃" };
                float pillW = 340f, pillH = 54f, gap = 26f;
                float totalW = pills.Length * pillW + (pills.Length - 1) * gap;
                float startX = (w - totalW) / 2f;
                float py = 650f;

                using (Font fPill = new Font("Microsoft YaHei UI", 21f, FontStyle.Bold, GraphicsUnit.Pixel))
                {
                    for (int i = 0; i < pills.Length; i++)
                    {
                        RectangleF pr = new RectangleF(startX + i * (pillW + gap), py, pillW, pillH);
                        using (GraphicsPath pp = RoundRect(pr, 27f))
                        using (SolidBrush bg = new SolidBrush(Color.FromArgb(165, 18, 24, 42)))
                        using (Pen border = new Pen(i % 2 == 0 ? Color.FromArgb(180, 34, 211, 238) : Color.FromArgb(180, 124, 92, 255), 1.8f))
                        using (SolidBrush tb = new SolidBrush(Color.FromArgb(245, 241, 245, 249)))
                        {
                            g.FillPath(bg, pp);
                            g.DrawPath(border, pp);
                            g.DrawString(pills[i], fPill, tb, pr, sf);
                        }
                    }
                }

                using (Font fFoot = new Font("Microsoft YaHei UI", 20f, FontStyle.Regular, GraphicsUnit.Pixel))
                using (SolidBrush fb = new SolidBrush(Color.FromArgb(180, 148, 163, 184)))
                {
                    g.DrawString("Windows 11 / 10 全局透明桌面宿主  +  Edge / Chrome 全站拓展", fFoot, fb, new RectangleF(0, 770, w, 46), sf);
                }

                bmp.Save(outPath, System.Drawing.Imaging.ImageFormat.Png);
            }
        }

        public static void GenerateOutro(string outPath)
        {
            int w = 1920, h = 1080;
            using (Bitmap bmp = new Bitmap(w, h, System.Drawing.Imaging.PixelFormat.Format32bppArgb))
            using (Graphics g = Graphics.FromImage(bmp))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;

                DrawObsidianBackdrop(g, w, h);
                DrawPrismEmblem(g, w / 2f, 290f, 52f);

                StringFormat sf = new StringFormat();
                sf.Alignment = StringAlignment.Center;
                sf.LineAlignment = StringAlignment.Center;

                using (Font fTitle = new Font("Microsoft YaHei UI", 56f, FontStyle.Bold, GraphicsUnit.Pixel))
                using (LinearGradientBrush tBrush = new LinearGradientBrush(
                    new RectangleF(0, 380, w, 100),
                    Color.FromArgb(255, 255, 255, 255),
                    Color.FromArgb(255, 196, 181, 253),
                    0f))
                {
                    g.DrawString("Obsidian Prism Desktop", fTitle, tBrush, new RectangleF(0, 385, w, 96), sf);
                }

                using (Font fMid = new Font("Microsoft YaHei UI", 30f, FontStyle.Bold, GraphicsUnit.Pixel))
                using (SolidBrush mb = new SolidBrush(Color.FromArgb(240, 103, 232, 249)))
                {
                    g.DrawString("桌面与网页双重沉浸光学体验 · 开源免费（GPL-3.0）", fMid, mb, new RectangleF(0, 500, w, 58), sf);
                }

                RectangleF box = new RectangleF(w / 2f - 460f, 595f, 920f, 170f);
                using (GraphicsPath bp = RoundRect(box, 20f))
                using (SolidBrush bg = new SolidBrush(Color.FromArgb(165, 15, 20, 35)))
                using (Pen bd = new Pen(Color.FromArgb(115, 255, 255, 255), 1.6f))
                {
                    g.FillPath(bg, bp);
                    g.DrawPath(bd, bp);
                }

                using (Font fInfo = new Font("Microsoft YaHei UI", 23f, FontStyle.Regular, GraphicsUnit.Pixel))
                using (SolidBrush ib1 = new SolidBrush(Color.FromArgb(235, 241, 245, 249)))
                using (SolidBrush ib2 = new SolidBrush(Color.FromArgb(205, 148, 163, 184)))
                {
                    g.DrawString("快捷键：Ctrl + Alt + P 打开设置   |   Alt + 鼠标 强制抓取宠物", fInfo, ib1, new RectangleF(box.X, box.Y + 28, box.Width, 50), sf);
                    g.DrawString("基于上游开源光学引擎 RMvdesi / obsidian-prism 延伸构建", fInfo, ib2, new RectangleF(box.X, box.Y + 92, box.Width, 50), sf);
                }

                bmp.Save(outPath, System.Drawing.Imaging.ImageFormat.Png);
            }
        }

        public static void GenerateCaptionOverlay(string outPath, string titleText, string subText)
        {
            int w = 1920, h = 1080;
            using (Bitmap bmp = new Bitmap(w, h, System.Drawing.Imaging.PixelFormat.Format32bppArgb))
            using (Graphics g = Graphics.FromImage(bmp))
            {
                g.Clear(Color.Transparent);
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;

                // 左上角放置毛玻璃字幕条，完整避开底部宠物舞台、右下角 GPU 液位瓶和居中弹窗
                RectangleF card = new RectangleF(44f, 36f, 820f, 108f);

                // 外发光底影
                RectangleF shadow = new RectangleF(card.X - 4f, card.Y - 4f, card.Width + 8f, card.Height + 8f);
                using (GraphicsPath sp = RoundRect(shadow, 22f))
                using (SolidBrush sb = new SolidBrush(Color.FromArgb(95, 0, 0, 0)))
                {
                    g.FillPath(sb, sp);
                }

                using (GraphicsPath cp = RoundRect(card, 18f))
                using (SolidBrush bg = new SolidBrush(Color.FromArgb(212, 12, 16, 28)))
                using (LinearGradientBrush borderBrush = new LinearGradientBrush(card, Color.FromArgb(220, 34, 211, 238), Color.FromArgb(220, 124, 92, 255), 15f))
                using (Pen borderPen = new Pen(borderBrush, 2.0f))
                {
                    g.FillPath(bg, cp);
                    g.DrawPath(borderPen, cp);
                }

                // 左侧霓虹竖条指示灯
                RectangleF bar = new RectangleF(card.X + 18f, card.Y + 20f, 6f, card.Height - 40f);
                using (GraphicsPath bp = RoundRect(bar, 3f))
                using (LinearGradientBrush barBrush = new LinearGradientBrush(bar, Color.FromArgb(255, 34, 211, 238), Color.FromArgb(255, 124, 92, 255), 90f))
                {
                    g.FillPath(barBrush, bp);
                }

                using (Font fMain = new Font("Microsoft YaHei UI", 28f, FontStyle.Bold, GraphicsUnit.Pixel))
                using (Font fSub = new Font("Microsoft YaHei UI", 20f, FontStyle.Regular, GraphicsUnit.Pixel))
                using (SolidBrush bMain = new SolidBrush(Color.FromArgb(255, 255, 255, 255)))
                using (SolidBrush bSub = new SolidBrush(Color.FromArgb(235, 165, 243, 252)))
                {
                    g.DrawString(titleText, fMain, bMain, new PointF(card.X + 38f, card.Y + 16f));
                    g.DrawString(subText, fSub, bSub, new PointF(card.X + 38f, card.Y + 60f));
                }

                bmp.Save(outPath, System.Drawing.Imaging.ImageFormat.Png);
            }
        }
    }
}
"@

Add-Type -TypeDefinition $csSource -ReferencedAssemblies System.Drawing

[PromoCardGen.Renderer]::GenerateIntro((Join-Path $CardsDir "intro.png"))
[PromoCardGen.Renderer]::GenerateOutro((Join-Path $CardsDir "outro.png"))

[PromoCardGen.Renderer]::GenerateCaptionOverlay(
    (Join-Path $CardsDir "cap1.png"),
    "01 · 光带揭幕隐藏壁纸（桌面图标置顶）",
    "Win11 24H2 双层下置引擎 · 光带与水波绝不挡住任何桌面文件"
)
[PromoCardGen.Renderer]::GenerateCaptionOverlay(
    (Join-Path $CardsDir "cap2.png"),
    "02 · 桌宠遇按键自动半透点穿",
    "UI Automation 实时感知按钮自动让位 · 按住 Alt 键随时抓走宠物"
)
[PromoCardGen.Renderer]::GenerateCaptionOverlay(
    (Join-Path $CardsDir "cap3.png"),
    "03 · 活动窗口流光边框 & 打字微水波",
    "300Hz 鼠标靠近闪光 · 零键盘记录安全触发打字水波"
)
[PromoCardGen.Renderer]::GenerateCaptionOverlay(
    (Join-Path $CardsDir "cap4.png"),
    "04 · 四标签中文控制中心（Ctrl + Alt + P）",
    "5 套棱镜配色 · 自定义壁纸 · 分应用避让规则与全站毛玻璃扩展"
)

Write-Host "CARDS_GENERATED_OK: $CardsDir"
Get-ChildItem $CardsDir -Name
