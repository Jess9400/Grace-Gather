-- Optional draft dates. Review calendar/tradition, copy and frequency first.
insert into private.letter_calendar(slug,kind,local_date,copy) values
('lent-2027','season','2027-02-10','{
"pt":{"subject":"Uma pausa para a Quaresma","body":"Que pequeno espaço você gostaria de abrir para a oração? Escreva uma intenção para esta semana."},
"en":{"subject":"A pause for Lent","body":"Where could you make a little room for prayer? Write down one intention for this week."},
"es":{"subject":"Una pausa para la Cuaresma","body":"¿Qué espacio puedes abrir para la oración? Escribe una intención para esta semana."},
"ru":{"subject":"Время Великого поста","body":"Когда можно найти минуту для молитвы? Запишите одно намерение на эту неделю."}}'),
('easter-2027','season','2027-03-28','{
"pt":{"subject":"Um novo começo na Páscoa","body":"Leia João 20:16. Imagine ouvir seu nome naquele jardim. Que esperança você quer guardar hoje?"},
"en":{"subject":"A new beginning at Easter","body":"Read John 20:16. Imagine hearing your name in that garden. What hope do you want to hold onto today?"},
"es":{"subject":"Un nuevo comienzo en Pascua","body":"Lee Juan 20:16. Imagina escuchar tu nombre en ese jardín. ¿Qué esperanza quieres guardar hoy?"},
"ru":{"subject":"Пасха и новое начало","body":"Прочитайте Иоанна 20:16. Представьте, что в том саду звучит ваше имя. Какую надежду хочется сохранить?"}}'),
('christmas-2027','season','2027-12-25','{
"pt":{"subject":"Uma lembrança de Natal","body":"Pense em alguém que fez você se sentir em casa. Que palavras de gratidão você escreveria hoje?"},
"en":{"subject":"A Christmas memory","body":"Think of someone who made you feel at home. What words of thanks would you write today?"},
"es":{"subject":"Un recuerdo de Navidad","body":"Piensa en alguien que te hizo sentir en casa. ¿Qué palabras de agradecimiento escribirías hoy?"},
"ru":{"subject":"Рождественское воспоминание","body":"Вспомните человека, рядом с которым вы чувствовали себя как дома. За что хочется сказать спасибо?"}}')
on conflict do nothing;
