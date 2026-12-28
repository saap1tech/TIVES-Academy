using System.Globalization;
using System.Numerics;
using System.Text.Json;
using System.Xml;
using System.Xml.Linq;
using Najm.Core;
using Najm.Core.Text;
using Najm.Lib;
using Najm.Skia;
using Najm.Text;
using Najm.Utils;
using SkiaSharp;

const string BoardFont = "TIVES Board";
try
{
    if (args.Length > 1)
        throw new ArgumentException("Usage: Tives.Board [font-file]");

    using var typesetter = new Typesetter();
    string? family = null;
    if (args.Length == 1)
    {
        typesetter.RegisterFamily(new FontFamily(BoardFont, new Dictionary<(FontWeight, FontSlant), FontFace>
        {
            [(FontWeight.Normal, FontSlant.Upright)] = new FontFace(args[0], File.ReadAllBytes(args[0])),
        }));
        family = BoardFont;
    }

    // The Python service sends its own frames and staging paths. This is a local subprocess.
    while (Console.ReadLine() is { } line)
    {
        var frame = JsonSerializer.Deserialize<Frame>(line) ?? throw new FormatException("Missing frame");
        using var reader = XmlReader.Create(new StringReader(frame.Svg), new XmlReaderSettings
        {
            DtdProcessing = DtdProcessing.Prohibit,
            MaxCharactersInDocument = 8 * 1024 * 1024,
        });
        var svg = XElement.Load(reader);
        SkiaExport.Png(() => new BoardScene(svg, family), frame.Output, at: 0, typesetter: typesetter);
    }
    return 0;
}
catch (Exception error)
{
    Console.Error.WriteLine(error.Message);
    return 1;
}

internal sealed record Frame(string Svg, string Output);

// Translate the SVG subset produced by src/board/render.mjs. Live and recorded boards share
// geometry and timing, and Najm handles rasterization, clipping, compositing and text.
internal sealed class BoardScene : Scene
{
    private readonly Dictionary<string, Rect> clips;
    private readonly bool rtl;
    private readonly string? family;

    public BoardScene(XElement svg, string? family)
    {
        this.family = family;
        if (svg.Name.LocalName != "svg")
            throw new FormatException("Expected a board SVG");
        rtl = Attr(svg, "direction") == "rtl";
        VirtualResolution = new Vector2(Number(svg, "width"), Number(svg, "height"));

        var view = Numbers(Attr(svg, "viewBox") ?? "");
        if (view.Length != 4 || view[2] <= 0 || view[3] <= 0)
            throw new FormatException("Invalid board viewBox");
        var scale = MathF.Min(VirtualResolution.X / view[2], VirtualResolution.Y / view[3]);
        var offset = (VirtualResolution - new Vector2(view[2], view[3]) * scale) / 2;
        var layer = Layers.Add(new ScreenLayer { ClearColor = ReadColor("#f9fbfc") });
        var ink = layer.Root.Add(new Node2D
        {
            Position = offset - new Vector2(view[0], view[1]) * scale,
            Scale = new Vector2(scale),
        });
        // The SVG background rectangle doubles as the camera bounds. Clip the camera
        // viewport before drawing, so zoomed ink cannot spill into the letterbox.
        ink.Clip = new Rect(view[0], view[1], view[2], view[3]);
        clips = svg.Elements().Where(x => x.Name.LocalName == "defs")
            .SelectMany(x => x.Elements().Where(y => y.Name.LocalName == "clipPath"))
            .ToDictionary(x => Attr(x, "id")!, x => Bounds(x.Elements().Single()));
        foreach (var mark in svg.Elements())
            Add(ink, mark);
    }

    private void Add(Node2D parent, XElement mark)
    {
        var opacity = Math.Clamp(Number(mark, "opacity", 1), 0, 1);
        if (opacity == 0)
            return;
        switch (mark.Name.LocalName)
        {
            case "defs":
                return;
            case "g":
                var group = parent.Add(new Node2D { Opacity = opacity });
                if (Attr(mark, "transform") is { } transform)
                {
                    if (!transform.StartsWith("translate(") || !transform.EndsWith(')'))
                        throw new FormatException("Unexpected board transform");
                    var shift = Numbers(transform[10..^1]);
                    group.Position = new Vector2(shift[0], shift[1]);
                }
                if (Attr(mark, "clip-path") is { } clip)
                    group.Clip = clips[clip[5..^1]];
                foreach (var child in mark.Elements())
                    Add(group, child);
                return;
            case "text":
                if (mark.Value.Length == 0)
                    return;
                var anchor = Attr(mark, "text-anchor");
                parent.Add(new TextNode(mark.Value)
                {
                    Anchor = anchor == "middle" ? TextAnchor.BaselineCenter :
                        (anchor == "end") != rtl ? TextAnchor.BaselineRight : TextAnchor.BaselineLeft,
                    Family = family,
                    Language = rtl ? "ar" : "en",
                    Position = Point(mark, "x", "y"),
                    Size = Number(mark, "font-size"),
                    Color = ReadColor(Attr(mark, "fill") ?? "#000000"),
                    Opacity = opacity,
                });
                return;
        }

        var path = new PathBuilder();
        switch (mark.Name.LocalName)
        {
            case "line":
                var start = Point(mark, "x1", "y1");
                var end = Point(mark, "x2", "y2");
                path.MoveTo(start.X, start.Y).LineTo(end.X, end.Y);
                break;
            case "rect":
                var radius = Number(mark, "rx");
                if (radius > 0)
                    path.AddRoundRect(Bounds(mark), new Vector2(radius));
                else
                    path.AddRect(Bounds(mark));
                break;
            case "circle":
                path.AddCircle(Point(mark, "cx", "cy"), Number(mark, "r"));
                break;
            case "ellipse":
                path.AddEllipse(Point(mark, "cx", "cy"), Point(mark, "rx", "ry"));
                break;
            case "path":
                SvgPath(path, Attr(mark, "d")!, parent, mark, opacity);
                break;
            default:
                throw new FormatException($"Unsupported board shape: {mark.Name.LocalName}");
        }

        var fill = Attr(mark, "fill") ?? (mark.Name.LocalName == "line" ? "none" : "#000000");
        var stroke = Attr(mark, "stroke") ?? "none";
        parent.Add(new Ink(path,
            fill == "none" ? null : Paint.Fill(ReadColor(fill)),
            stroke == "none" ? null : Paint.Stroke(ReadColor(stroke), Number(mark, "stroke-width", 1),
                cap: Attr(mark, "stroke-linecap") == "round" ? LineCap.Round : LineCap.Butt,
                join: Attr(mark, "stroke-linejoin") == "round" ? LineJoin.Round : LineJoin.Miter))
        { Opacity = opacity });
    }

    private static void SvgPath(PathBuilder path, string data, Node2D parent, XElement mark, float opacity)
    {
        using var skia = SKPath.ParseSvgPathData(data) ?? throw new FormatException("Invalid board path");
        using var verbs = skia.CreateRawIterator();
        var p = new SKPoint[4];
        for (var verb = verbs.Next(p); verb != SKPathVerb.Done; verb = verbs.Next(p))
        {
            switch (verb)
            {
                case SKPathVerb.Move: path.MoveTo(p[0].X, p[0].Y); break;
                case SKPathVerb.Line: path.LineTo(p[1].X, p[1].Y); break;
                case SKPathVerb.Quad: path.QuadTo(p[1].X, p[1].Y, p[2].X, p[2].Y); break;
                case SKPathVerb.Cubic: path.CubicTo(p[1].X, p[1].Y, p[2].X, p[2].Y, p[3].X, p[3].Y); break;
                case SKPathVerb.Close: path.Close(); break;
                case SKPathVerb.Conic:
                    var weight = verbs.ConicWeight();
                    // SVG arcs are rational quadratics in Skia. Subdivide into polynomial quads.
                    var quads = SKPath.ConvertConicToQuads(p[0], p[1], p[2], weight, 3);
                    for (var i = 1; i + 1 < quads.Length; i += 2)
                        path.QuadTo(quads[i].X, quads[i].Y, quads[i+1].X, quads[i+1].Y);
                    break;
            }
        }
        if (Attr(mark, "marker-end") is null)
            return;

        using var measure = new SKPathMeasure(skia);
        if (!measure.GetPositionAndTangent(measure.Length, out var tip, out var tangent))
            return;
        var origin = new Vector2(tip.X, tip.Y);
        var heading = new Vector2(tangent.X, tangent.Y);
        var side = new Vector2(-heading.Y, heading.X);
        var size = Number(mark, "stroke-width", 1) * 3;
        var top = origin - heading * size * 1.6f - side * size;
        var point = origin + heading * size * .4f;
        var bottom = origin - heading * size * 1.6f + side * size;
        var marker = new PathBuilder().MoveTo(top.X, top.Y).LineTo(point.X, point.Y)
            .LineTo(bottom.X, bottom.Y).Close();
        parent.Add(new Ink(marker, Paint.Fill(ReadColor("#142631")), null) { Opacity = opacity });
    }

    private static Rect Bounds(XElement x) =>
        new(Number(x, "x"), Number(x, "y"), Number(x, "width"), Number(x, "height"));
    private static Vector2 Point(XElement x, string xName, string yName) =>
        new(Number(x, xName), Number(x, yName));
    private static string? Attr(XElement x, string name) => (string?)x.Attribute(name);
    private static float Number(XElement x, string key, float fallback = 0) =>
        Attr(x, key) is { } value ? float.Parse(value, CultureInfo.InvariantCulture) : fallback;
    private static float[] Numbers(string value) =>
        value.Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Select(n => float.Parse(n, CultureInfo.InvariantCulture)).ToArray();
    private static Color ReadColor(string value)
    {
        var color = SKColor.Parse(value);
        return Color.Srgb(color.Red / 255f, color.Green / 255f, color.Blue / 255f, color.Alpha / 255f);
    }
}

internal sealed class Ink(PathBuilder path, Paint? fill, Paint? stroke) : Drawable
{
    public override void Render(IDrawContext2D context)
    {
        if (fill is { } interior)
            context.DrawPath(path, interior);
        if (stroke is { } outline)
            context.DrawPath(path, outline);
    }
}
