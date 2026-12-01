import {publisherExcerpt} from './publisher-excerpt.ts';
Deno.test('feed excerpts come from the narrative, not repeated cover metadata',()=>{
 const text=publisherExcerpt(['Topic: Gratitude\nA Quiet Morning\n\nMary stopped to help a neighbour.'],'A Quiet Morning');
 if(text!=='Mary stopped to help a neighbour.') throw Error(text);
 const flat=publisherExcerpt(['Topic: Gratitude A Quiet Morning Mary stopped to help a neighbour.'],'A Quiet Morning');
 if(flat!==text) throw Error(flat);
 if(publisherExcerpt(['Short.'],'Title')!=='Short.') throw Error('short text altered');
});
Deno.test('cover cleanup preserves the opening paragraph and its quotation marks',()=>{
 const intro='Back in 2002, our family faced a dramatic personal crisis.';
 if(publisherExcerpt(['Topic: Hope Jesus is Alive '+intro+'\n\nLater events followed.'],'Jesus is Alive')!==intro+' Later events followed.') throw Error('opening paragraph lost');
 const quote='“Do You Believe in Miracles? Yes!” Those were his words.';
 if(publisherExcerpt(['Topic: Hope\n\nMiracle or Magical?\n\n'+quote],'Miracle or Magical')!==quote) throw Error('cover punctuation or quote altered');
 if(publisherExcerpt(['Topic: Creation Discovering God’s Creation\n\nThey returned home.'],"Discovering God's Creation")!=='They returned home.') throw Error('apostrophe mismatch');
 if(publisherExcerpt(['Topic: Hope\n\nA Different Cover Title\n\nThe story begins here.'],'Catalogue title')!=='The story begins here.') throw Error('cover retained');
 if(publisherExcerpt(['Topic: Hope A different title A narrative with no reliable boundary.'],'Catalogue title')!=='') throw Error('ambiguous opening must not be discarded');
});
