import {btn,esc} from '../preview/ui.js';
export const deskNotice='desk-ai-2026-12-06';
export const canUseAI=a=>a?.notice===deskNotice&&a.accepted===true&&a.tester===true&&a.enabled===true;
export function aiChoices(a){
  const head='<div class="section-line"><h2>AI study choices</h2>'+btn('close','Close','link')+'</div>';
  if(!a?.tester||a.notice!==deskNotice)return head+'<p>AI is unavailable for this account. Your saved study material is available in Classes.</p>';
  const voice=a.can_offer_voice?'<label class="desk-consent"><input type="checkbox" name="voice" '+(a.voice?'checked':'')+'> Allow transcription when I choose to send a recording (up to 30 seconds).</label>':'';
  return head+'<form data-ai-choices class="desk-ai-notice"><p>With AI enabled, OpenAI receives the schoolwork text you choose, your study request, or your answer and the relevant study material. Feedback can be wrong. You can correct a result before continuing.</p>'+
    '<p>Use only synthetic or de-identified material. Remove names, contact details and private information about yourself or others before uploading or answering. Confirm generated material before adding it to your workspace.</p>'+
    '<p>Permission applies across your devices. You can withdraw here at any time. Existing material stays available. Family participation requires separate authorization.</p><a class="textlink" href="privacy.html" target="_blank" rel="noopener">Privacy notice</a>'+
    '<label class="desk-consent"><input type="checkbox" name="accept" required '+(a.accepted?'checked':'')+'> I agree to these AI study terms and the processing described above.</label>'+voice+
    '<div class="actions"><button type="submit" class="button primary">'+(a.accepted?'Save choices':'Enable AI for my studies')+'</button>'+(a.accepted?btn('withdraw-ai','Withdraw permission','link'):btn('decline-ai','Continue without AI','link'))+'</div><p role="status"></p><small>Notice '+esc(deskNotice)+'</small></form>';
}
