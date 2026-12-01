import {publisherExcerpt} from './publisher-excerpt.ts';
Deno.test('feed excerpts come from the narrative, not repeated cover metadata',()=>{
 const text=publisherExcerpt(['Topic: Gratitude\nA Quiet Morning\n\nMary stopped to help a neighbour.'],'A Quiet Morning');
 if(text!=='Mary stopped to help a neighbour.') throw Error(text);
 const flat=publisherExcerpt(['Topic: Gratitude A Quiet Morning Mary stopped to help a neighbour.'],'A Quiet Morning');
 if(flat!==text) throw Error(flat);
 if(publisherExcerpt(['Short.'],'Title')!=='Short.') throw Error('short text altered');
});
