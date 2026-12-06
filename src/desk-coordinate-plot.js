// Points come from the same validated numerical prompt used to grade the slope.
export function coordinatePlot(points){
  if(!points)return '';
  const bounds=axis=>[Math.min(0,...points.map(p=>p[axis]))-1,Math.max(0,...points.map(p=>p[axis]))+1];
  const [left,right]=bounds(0),[low,high]=bounds(1);
  const x=n=>30+235*(n-left)/(right-left),y=n=>125-110*(n-low)/(high-low);
  const [a,b]=points;
  return '<figure class="desk-coordinates"><svg viewBox="0 0 300 150" role="img" aria-label="Line segment from ('+a.join(', ')+') to ('+b.join(', ')+')">'+
    '<path d="M18 '+y(0)+' H280 M'+x(0)+' 8 V135" fill="none" stroke="var(--muted)"/><path d="M'+x(a[0])+' '+y(a[1])+' L'+x(b[0])+' '+y(b[1])+'" stroke="var(--accent)" stroke-width="3"/>'+
    points.map(([px,py])=>'<circle cx="'+x(px)+'" cy="'+y(py)+'" r="4" fill="var(--accent)"/><text x="'+x(px)+'" y="'+(y(py)+(py===Math.max(a[1],b[1])?-7:17))+'" text-anchor="middle">('+px+', '+py+')</text>').join('')+
    '<text x="284" y="'+y(0)+'">x</text><text x="'+(x(0)+5)+'" y="12">y</text></svg></figure>';
}
