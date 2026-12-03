export function validateFilters(input, definitions) {
  if (!Array.isArray(input) || !input.length || input.length>4) throw new RangeError('Select one to four screening conditions.');
  const available=new Set(definitions.map(item=>item.key));
  return input.map(condition=>{
    if (!condition || !available.has(condition.metric)) throw new RangeError('Unknown screening metric.');
    function bound(value) {
      if (value==null) return null;
      if (typeof value!=='number' && typeof value!=='string') throw new RangeError('Screening bounds must be numbers.');
      if (typeof value==='string' && !value.trim()) throw new RangeError('Screening bounds must be numbers.');
      const parsed=Number(value);
      if (!Number.isFinite(parsed)) throw new RangeError('Screening bounds must be finite.');
      return parsed;
    }
    const minimum=bound(condition.minimum),maximum=bound(condition.maximum);
    if ((minimum==null && maximum==null) || (minimum!=null && maximum!=null && minimum>maximum)) {
      throw new RangeError('Each condition needs an ordered minimum or maximum.');
    }
    return {metric:condition.metric,minimum,maximum};
  });
}

export function assessFilters(metrics, filters) {
  const observations=filters.map(filter=>metrics.find(metric=>metric.key===filter.metric) || null);
  const unavailable=observations.some(metric=>metric?.value==null || !Number.isFinite(metric.value));
  const matches=!unavailable && observations.every((metric,index)=>{
    const {minimum,maximum}=filters[index];
    return (minimum==null || metric.value>=minimum) && (maximum==null || metric.value<=maximum);
  });
  return {metrics:observations,unavailable,matches};
}
