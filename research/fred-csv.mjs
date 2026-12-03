export function parseFredCsv(text,id,now=new Date()) {
  const lines=text.trim().split(/\r?\n/);
  const header=lines.shift()?.split(',').map(value=>value.replaceAll('"',''));
  if (!header || !['DATE','observation_date'].includes(header[0]) || header[1]!==id) throw new Error('Unexpected FRED response.');
  const cutoff=new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear()-6);
  const earliest=cutoff.toISOString().slice(0,10);
  const rows=[];
  for (const line of lines) {
    const [date,value]=line.split(',').map(value=>value?.replaceAll('"',''));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0,10)!==date || date<earliest || value==='.' || value==='' || value==null) continue;
    const n=Number(value);
    if (Number.isFinite(n)) rows.push({observation_date:date,value:n});
  }
  if (!rows.length) throw new Error('FRED returned no observations.');
  return rows;
}
