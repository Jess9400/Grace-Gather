import test from 'node:test';
import assert from 'node:assert/strict';
import {publisherBlocks, storyExcerpt} from '../src/lib/publisher-prose.ts';

test('publisher reading removes the duplicated cover title and preserves paragraphs and source headings',()=>{
 const blocks=publisherBlocks(['Topic: Listening\nA Quiet Morning\n\nMary walked home.\nShe noticed her neighbour.\n\nClosing Prayer\n\nLord, help me listen.'],'A Quiet Morning');
 assert.deepEqual(blocks,[{kind:'paragraph',text:'Mary walked home. She noticed her neighbour.'},{kind:'heading',text:'Closing Prayer'},{kind:'paragraph',text:'Lord, help me listen.'}]);
});
test('flattened cached text is readable without losing words, punctuation or numbers',()=>{
 const sentence='Dr. Adams paid 3.50 for a book. “Why?” she asked. He opened it! ';
 const text=sentence.repeat(30).trim();
 const blocks=publisherBlocks([text],'Other title');
 assert.ok(blocks.length>2);
 assert.equal(blocks.map(x=>x.text).join(' '),text);
});
test('a title repeated later in the story is not removed',()=>{
 const text='I remember A Quiet Morning. That title stayed with me.';
 assert.equal(publisherBlocks([text],'A Quiet Morning')[0].text,text);
});
test('feed quotations end at a word boundary and do not add invented content',()=>{
 assert.equal(storyExcerpt('A short true story.'),'A short true story.');
 const excerpt=storyExcerpt('One two three four five six seven',19);
 assert.equal(excerpt,'One two three four…');
});
test('cover metadata cannot consume the opening story paragraph',()=>{
 const intro='Back in 2002, our family faced a dramatic personal crisis.';
 const blocks=publisherBlocks(['Topic: Hope Jesus is Alive '+intro+'\n\nLater events followed.'],'Jesus is Alive');
 assert.equal(blocks.map(x=>x.text).join(' '),intro+' Later events followed.');
 assert.equal(publisherBlocks(['Topic: Miracles\n\nMiracle or Magical?\n\n“Do You Believe in Miracles? Yes!”'],'Miracle or Magical')[0].text,'“Do You Believe in Miracles? Yes!”');
 assert.deepEqual(publisherBlocks(['A paragraph. Closing Prayer Lord, help me listen.'],'Other title').slice(1),[{kind:'heading',text:'Closing Prayer'},{kind:'paragraph',text:'Lord, help me listen.'}]);
});
