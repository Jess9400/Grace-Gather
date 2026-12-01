import test from 'node:test';
import assert from 'node:assert/strict';
import {notificationTime} from '../src/lib/notification-time.ts';
test('notification timestamps use the device timezone and supported language',()=>{
 const value='2026-12-01T13:35:00Z';
 for(const language of ['en','pt','es','ru']) assert.equal(notificationTime(value,language),new Date(value).toLocaleString(language,{dateStyle:'medium',timeStyle:'short'}));
 for(const value of [undefined,'','invalid']) assert.equal(notificationTime(value,'en'),'');
});
