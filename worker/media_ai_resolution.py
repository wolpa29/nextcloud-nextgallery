"""Fit the complete image into a measured encoder area and patch grid."""
import math


def draft_jpeg(image, max_edge):
    """Decode a JPEG at a native reduced scale, retaining the entire frame.

    Call after checking the original dimensions, before loading or rotating.
    A square draft request prevents downsampling long, thin panoramas.
    """
    if image.format != 'JPEG' or max(image.size) < 2 * max_edge:
        return
    longest = max(image.size)
    target = tuple(max(1, side * max_edge // longest) for side in image.size)
    image.draft('RGB', target)


def image_box(width, height, edge, pixels, grid=32):
    if type(pixels) is not int or pixels < grid * grid or edge < grid:
        raise ValueError('Invalid encoder pixel budget')
    best = None
    # Enumerating grid columns maximizes real image scale, not padding area.
    for w in range(grid, min(edge, math.ceil(width / grid) * grid) + 1, grid):
        h = min(edge // grid * grid, pixels // (w * grid) * grid,
                math.ceil(height / grid) * grid)
        if h < grid:
            continue
        scale = min(1, w / width, h / height)
        candidate = (scale, -w * h, w, h)
        if best is None or candidate > best:
            best = candidate
    if best is None:
        raise ValueError('Image cannot fit encoder limits')
    scale = best[0]
    size = (min(width, max(1, round(width * scale))), min(height, max(1, round(height * scale))))
    canvas = (math.ceil(size[0] / grid) * grid, math.ceil(size[1] / grid) * grid)
    return size, canvas


def fit_image(image, edge, pixels, report=None, *, source_size=None):
    from PIL import Image
    source = source_size or image.size
    size, canvas = image_box(*source, edge, pixels)
    if size != image.size:
        image = image.resize(size, Image.Resampling.LANCZOS)
    if canvas != size:
        padded = Image.new('RGB', canvas, 'white')
        padded.paste(image, (0, 0))
        image = padded
    if report is not None:
        report.update(content_width=size[0], content_height=size[1],
                      padding_right=canvas[0]-size[0], padding_bottom=canvas[1]-size[1],
                      model_max_pixels=pixels, encoder_grid=32, resized=size != source)
    return image
