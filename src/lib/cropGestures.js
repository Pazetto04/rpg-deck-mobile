const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const geometry = (image, crop) => {
  const side = Math.min(image.width, image.height) / crop.zoom;
  return {
    side,
    x: (image.width - side) * crop.x,
    y: (image.height - side) * crop.y,
  };
};

// Touch coordinates are in points. Global coordinates track movement; local
// coordinates locate the initial focal point within the square crop viewport.
export function cropGesture(image, crop, session, touches, size) {
  const points = touches
    .filter((p) => [p.x, p.y, p.localX, p.localY].every(Number.isFinite))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))
    .slice(0, 2);
  if (!points.length || size <= 0) return { crop, session: null };
  const count = points.length;
  const signature = points.map((p) => p.id).join(",");
  const center = {
    x: points.reduce((sum, p) => sum + p.x, 0) / count,
    y: points.reduce((sum, p) => sum + p.y, 0) / count,
  };
  const distance =
    count === 2
      ? Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y)
      : 0;
  if (!session || session.signature !== signature || session.size !== size) {
    const bounds = geometry(image, crop);
    const local = {
      x: points.reduce((sum, p) => sum + p.localX, 0) / count,
      y: points.reduce((sum, p) => sum + p.localY, 0) / count,
    };
    return {
      crop,
      session: {
        signature,
        size,
        crop: { ...crop },
        center,
        local,
        distance,
        anchor: {
          x: bounds.x + (local.x * bounds.side) / size,
          y: bounds.y + (local.y * bounds.side) / size,
        },
      },
    };
  }
  const zoom =
    count === 2 && session.distance > 1
      ? clamp((session.crop.zoom * distance) / session.distance, 1, 4)
      : session.crop.zoom;
  const side = Math.min(image.width, image.height) / zoom;
  const localX = session.local.x + center.x - session.center.x;
  const localY = session.local.y + center.y - session.center.y;
  const rangeX = image.width - side,
    rangeY = image.height - side;
  return {
    session,
    crop: {
      zoom,
      x:
        rangeX > 0
          ? clamp((session.anchor.x - (localX * side) / size) / rangeX, 0, 1)
          : 0.5,
      y:
        rangeY > 0
          ? clamp((session.anchor.y - (localY * side) / size) / rangeY, 0, 1)
          : 0.5,
    },
  };
}
