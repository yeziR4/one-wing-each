// Called only in the camera worker. Do not send points or images to the page.
// Eye corners, nose tip, inner lips and mouth corners in the 478-point face mesh.
export function poseOf(points) {
  if (!points || points.length < 292) return null
  const [a,b,n,u,v,l,r] = [33,263,1,13,14,61,291].map(i => points[i])
  if (![a,b,n,u,v,l,r].every(p => p && Number.isFinite(p.x) && Number.isFinite(p.y))) return null
  const dx=b.x-a.x, dy=b.y-a.y, span=Math.hypot(dx,dy)
  if (span < 1e-5 || Math.abs(dx) < span * .55) return null
  const distance=(p,q) => Math.hypot(p.x-q.x,p.y-q.y)/span
  // Relative measurements cancel distance and translation. Calibration handles a mirrored feed.
  const turn=((n.x-(a.x+b.x)/2)*dx+(n.y-(a.y+b.y)/2)*dy)/(span*span)
  const pose = [Math.atan(dy/dx), turn, distance(u,v), distance(l,r)]
  return pose.every(x=>Number.isFinite(x) && Math.abs(x)<1.5) ? pose : null
}
