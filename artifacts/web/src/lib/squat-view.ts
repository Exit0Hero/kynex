/** Explicit experimental session option. Never switch the view during a rep.
 * Both legs remain required. The frontal alignment rules do not apply in profile. */
export function squatView<T extends {id:string;view:string;faults:readonly object[]}>(
  def:T, experimental:boolean,
  read=()=>sessionStorage.getItem('kynex-squat-view'),
):T{
  if(!experimental || def.id!=='squat')return def;
  try {
    if(read()==='side')return {...def,view:'side' as const,faults:def.faults.map(rule=>({...rule,assessable:()=>false}))};
  } catch { /* Keep prescribed view when browser storage is blocked. */ }
  return def;
}
