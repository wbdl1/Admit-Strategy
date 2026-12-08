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

export function visualFigure(exercise,escape){
  if(!exercise?.type)return coordinatePlot(exercise?.points);
  if(exercise.type==='Flow'){
    return '<figure class="desk-flow"><figcaption>Direction of flow</figcaption><ol>'+exercise.labels.map(label=>'<li>'+escape(label)+'</li>').join('')+'</ol></figure>';
  }
  const {points,x,y,type}=exercise;
  const values=points.map(p=>p[1]),low=Math.min(0,...values),high=Math.max(0,...values);
  const scale=n=>108-88*(n-low)/(high-low||1);
  const position=i=>40+i*240/(points.length-1);
  const bars=type==='Bar chart';
  const marks=bars?points.map(([,n],i)=>'<rect x="'+(position(i)-8)+'" y="'+Math.min(scale(n),scale(0))+'" width="16" height="'+Math.abs(scale(n)-scale(0))+'" fill="var(--accent)"/>').join(''):
    '<polyline fill="none" stroke="var(--accent)" stroke-width="2.5" points="'+points.map(([,n],i)=>position(i)+','+scale(n)).join(' ')+'"/>'+points.map(([,n],i)=>'<circle cx="'+position(i)+'" cy="'+scale(n)+'" r="3.5" fill="var(--accent)"/>').join('');
  const numbered=points.some(([label])=>label.length>7)||points.length>5;
  return '<figure class="desk-coordinates desk-readings"><figcaption>'+escape(y)+' by '+escape(x)+'</figcaption><svg viewBox="0 0 320 136" role="img" aria-label="'+escape(type+' of '+y+' by '+x+'. Exact readings follow.')+'">'+
    '<path d="M30 14 V108 M30 '+scale(0)+' H296" stroke="var(--muted)" fill="none"/>'+marks+
    points.map(([label,n],i)=>'<text x="'+position(i)+'" y="'+(scale(n)-6)+'" text-anchor="middle">'+n+'</text><text x="'+position(i)+'" y="128" text-anchor="middle">'+escape(numbered?String(i+1):label)+'</text>').join('')+'</svg>'+
    '<details'+(numbered?' open':'')+'><summary>Read values</summary><table><thead><tr>'+(numbered?'<th>Point</th>':'')+'<th>'+escape(x)+'</th><th>'+escape(y)+'</th></tr></thead><tbody>'+
    points.map(([label,n],i)=>'<tr>'+(numbered?'<td>'+(i+1)+'</td>':'')+'<th scope="row">'+escape(label)+'</th><td>'+n+'</td></tr>').join('')+'</tbody></table></details></figure>';
}
