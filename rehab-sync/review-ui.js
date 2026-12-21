async function sessionReview(id){
  const owner=currentUser, pane=$ky('review-pane');
  const ticket=pane.dataset.session=id;
  pane.hidden=false;
  pane.textContent='正在读取本场记录…';
  pane.scrollIntoView({block:'nearest'});
  try{
    const r=await rpc('review',{id});
    if(currentUser!==owner||ticket!==pane.dataset.session)return;
    pane.replaceChildren();
    const heading=document.createElement('h3'), close=document.createElement('button');
    close.type='button'; close.className='btn btn-outline'; close.textContent='收起';
    close.style.float='right';
    close.onclick=()=>{pane.hidden=true;pane.dataset.session=''};
    heading.textContent=titles[r.game]+' · 本场记录';
    pane.append(close,heading);
    const grid=document.createElement('div'); grid.className='ky-form';
    const add=(label,n,unit='')=>{
      if(n==null)return;
      const cell=document.createElement('div'),name=document.createElement('div'),value=document.createElement('strong');
      name.className='ky-note';name.style.margin='0 0 2px';name.textContent=label;
      value.textContent=n+unit;cell.append(name,value);grid.append(cell);
    };
    add('患侧',({left:'左侧',right:'右侧',both:'双侧',unknown:'未记录'})[r.affected_side]);
    add('辅助方式',({independent:'独立完成',assisted:'他人辅助',supported:'器具支撑',unknown:'未记录'})[r.assistance]);
    add('上肢分期',r.arm_stage,' 期');add('手部分期',r.hand_stage,' 期');add('FMA-UE',r.fma_ue,' / 66');add('原评估日期',r.assessed_on);
    add('训练前疼痛',r.pain_before,' / 10');add('训练后疼痛',r.pain_after,' / 10');
    add('训练前疲劳',r.fatigue_before,' / 10');add('训练后疲劳',r.fatigue_after,' / 10');
    add('有效信号采样',r.valid_count,' 条');add('连续有效信号时长',r.observed_seconds,' 秒');
    add('左臂抬臂峰值',r.left_arm_peak_deg,'°');add('右臂抬臂峰值',r.right_arm_peak_deg,'°');
    add('躯干侧倾峰值',r.trunk_lean_peak_deg,'°');add('抬臂达标计数峰值',r.arm_success_peak);
    add('左手旋前计数峰值',r.left_pronation_peak);add('左手旋后计数峰值',r.left_supination_peak);
    add('右手旋前计数峰值',r.right_pronation_peak);add('右手旋后计数峰值',r.right_supination_peak);
    add('左手最高分',r.left_hand_score_peak);add('右手最高分',r.right_hand_score_peak);
    add('平均注意力',r.attention_avg);add('头倾绝对峰值',r.head_tilt_abs_peak_deg,'°');
    if(r.fusion_steps)add('有信号的环节',r.fusion_steps.split(',').map(x=>({RightArm:'右臂',LeftArm:'左臂',Stars:'星空',Meadow:'草地',Fingers:'手指',Sea:'海上'})[x]||x).join('、'));
    const note=document.createElement('p');note.className='ky-note';
    note.textContent=(r.valid_count?'计数为有效采样中的最高读数。':'本场还没有有效信号。')+'仅累计相邻有效采样的间隔，排除键盘练习。训练中可再次点击详情刷新。';
    pane.append(grid,note);
  }catch(e){if(currentUser===owner)pane.textContent=e.message}
}
