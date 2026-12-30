(async () => {
  const lang = document.documentElement.lang.split('-')[0];
  const [title,email,consent,join,pending,confirm,remove,done,removed,error] = {
    en:['Letters from Grace & Gather','Email','I want occasional emails with reflections, news and offers. I can unsubscribe anytime.','Sign up','If you’re new, check your inbox to confirm within 24 hours.','Confirm subscription','Unsubscribe','Your subscription is confirmed.','You’re unsubscribed.','Please try again or contact hello@graceandgather.online.'],
    pt:['Cartas do Grace & Gather','E-mail','Quero receber reflexões, novidades e ofertas por e-mail de vez em quando. Posso cancelar quando quiser.','Quero receber','Se for sua primeira inscrição, confira seu e-mail e confirme em até 24 horas.','Confirmar inscrição','Cancelar inscrição','Inscrição confirmada.','Inscrição cancelada.','Tente novamente ou escreva para hello@graceandgather.online.'],
    es:['Cartas de Grace & Gather','Correo electrónico','Quiero recibir correos ocasionales con reflexiones, noticias y ofertas. Puedo cancelar cuando quiera.','Suscribirme','Si eres nuevo, revisa tu correo y confirma en 24 horas.','Confirmar suscripción','Cancelar suscripción','Suscripción confirmada.','Suscripción cancelada.','Vuelve a intentarlo o escribe a hello@graceandgather.online.'],
    ru:['Письма от Grace & Gather','Электронная почта','Хочу иногда получать размышления, новости и предложения по почте. Я могу отписаться в любой момент.','Подписаться','Если вы подписываетесь впервые, проверьте почту и подтвердите подписку в течение суток.','Подтвердить подписку','Отписаться','Подписка подтверждена.','Вы отписались.','Повторите попытку или напишите на hello@graceandgather.online.']
  }[lang];
  const endpoint='https://gxuwmgztksktacwvdipy.supabase.co/functions/v1/newsletter';
  const box=document.querySelector('#letters'), form=box.querySelector('form'), button=form.querySelector('button'), status=box.querySelector('output');
  const settings=location.hash.match(/^#preferences=([a-f0-9-]{36})$/);
  if(settings){
    const [heading,save,saved,...names]={
      en:['Keep the emails you want','Save preferences','Preferences saved.','Reflections and discussions','Product news','Offers','Inactivity reminders','Gatherings','Discussion replies','Prayer series','Bible study series'],
      pt:['Escolha quais e-mails manter','Salvar preferências','Preferências salvas.','Reflexões e discussões','Novidades','Ofertas','Lembretes de pausa','Encontros','Respostas','Série de oração','Estudo bíblico'],
      es:['Elige qué correos conservar','Guardar preferencias','Preferencias guardadas.','Reflexiones y debates','Novedades','Ofertas','Recordatorios de pausa','Encuentros','Respuestas','Serie de oración','Estudio bíblico'],
      ru:['Какие письма оставить?','Сохранить','Настройки сохранены.','Размышления и обсуждения','Новости','Предложения','Напоминания','Встречи','Ответы','Молитва','Изучение Библии']
    }[lang];
    const keys=['letters','news','offers','pause','gather','replies','prayer','study'];
    const request=async choices=>{
      const res=await fetch(endpoint.replace(/newsletter$/,'letters'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'options',ticket:settings[1],lang,choices})});
      if(!res.ok)throw Error();
      return res.json();
    };
    form.hidden=true;
    box.hidden=false;
    box.querySelector('h2').textContent=heading;
    try{
      const {choices}=await request();
      const fields=form.querySelector('fieldset');
      fields.replaceChildren();
      keys.forEach((k,i)=>{
        if(!choices.includes(k))return;
        const label=document.createElement('label'),input=document.createElement('input');
        input.type='checkbox';input.value=k;input.checked=true;
        label.append(input,' '+names[i]);fields.append(label);
      });
      button.textContent=save;
      form.onsubmit=async e=>{
        e.preventDefault();button.disabled=true;
        const selected=Array.from(fields.querySelectorAll('input:checked'),el=>el.value);
        try{
          if(!(await request(selected)).ok)throw Error();
          status.textContent=selected.length?saved:removed;
          form.hidden=true;
          history.replaceState(null,'',location.pathname+location.search);
        }catch{status.textContent=error;button.disabled=false;}
      };
      form.hidden=false;button.focus();
    }catch{status.textContent=error;}
    return;
  }
  const match=location.hash.match(/^#(confirm|unsubscribe)=([a-f0-9-]{36})$/);
  if(!match){
    try { if(!(await (await fetch(endpoint)).json()).ready)return; } catch {return;}
  }
  box.querySelector('h2').textContent=title;
  form.querySelector('span').textContent=consent;
  form.querySelector('strong').textContent=email;
  form.querySelector('fieldset').disabled=!!match;
  form.querySelector('fieldset').hidden=!!match;
  button.textContent=match?(match[1]==='confirm'?confirm:remove):join;
  form.onsubmit=async e=>{
    e.preventDefault();
    button.disabled=true;
    status.textContent='';
    try {
      const data=match?{action:match[1],token:match[2]}:{action:'subscribe',email:form.elements.email.value,consent:form.elements.consent.checked,lang};
      const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      if(!res.ok||!(await res.json()).ok)throw Error();
      form.hidden=true;
      status.textContent=match?(match[1]==='confirm'?done:removed):pending;
      if(match)history.replaceState(null,'',location.pathname+location.search);
    } catch {status.textContent=error;button.disabled=false;}
  };
  box.hidden=false;
  if(match)button.focus();
})();
