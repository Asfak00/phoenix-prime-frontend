<?php
// sersetup
if(!in_array($_SERVER['REMOTE_ADDR'],['127.0.0.1','::1',$_SERVER['SERVER_ADDR']??''])) out(404);
// Next.js er Admin panel ta api kora hoiyeche 
q('CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,ends INTEGER NOT NULL)');
$fn=basename($path); $in=json_decode(file_get_contents('php://input'),true)??[];
$token=$_SERVER['HTTP_X_ADMIN_TOKEN']??''; $th=hash('sha256',$token);
$reply=function($data){ header('Content-Type: application/json'); echo json_encode(['data'=>$data]); exit; };
$saved=q("SELECT value FROM settings WHERE key='password'")->fetchColumn();
if($fn=='hasPassword') $reply((bool)$saved);
if($fn=='login'){ if(tooMany('login',8,15)) out(429);
 if(!$saved||!password_verify($in['password']??'',$saved)) $reply(null);
 $t=bin2hex(random_bytes(32)); q('DELETE FROM sessions WHERE ends<?',[time()]);
 q('INSERT INTO sessions VALUES(?,?)',[hash('sha256',$t),time()+7*86400]); $reply($t); }
if(!q('SELECT 1 FROM sessions WHERE token=? AND ends>?',[$th,time()])->fetchColumn()) out(401);
$row=fn($r)=>['id'=>$r['id'],'kind'=>$r['kind'],'created'=>$r['created'],'name'=>$r['name'],'phone'=>$r['phone'],'answers'=>json_decode($r['answers'],true),'callAt'=>$r['call_at'],'callMins'=>$r['call_mins'],'status'=>$r['status'],'note'=>$r['note']];
$rows=fn($sql,$a=[])=>array_map($row,q($sql,$a)->fetchAll());

switch($fn){
 case 'me': $reply(true);
 case 'logout': q('DELETE FROM sessions WHERE token=?',[$th]); $reply(true);
 case 'getPlan': $reply(setting('plan'));
 case 'savePlan': q('REPLACE INTO settings VALUES(?,?)',['plan',json_encode($in['value'])]); $reply(true);
 case 'saveForm': if(!in_array($in['kind'],['nurse','patient'])) out(400); q('REPLACE INTO settings VALUES(?,?)',['form:'.$in['kind'],json_encode($in['value'])]); $reply(true);
 case 'list': $w=['1=1']; $a=[];
  foreach(['kind','status'] as $k) if(!empty($in[$k])){ $w[]="$k=?"; $a[]=$in[$k]; }
  $w=implode(' AND ',$w); $off=(max(1,(int)($in['page']??1))-1)*40;
  $reply(['total'=>(int)q("SELECT count(*) FROM requests WHERE $w",$a)->fetchColumn(),'rows'=>$rows("SELECT * FROM requests WHERE $w ORDER BY created DESC LIMIT 40 OFFSET $off",$a)]);
 case 'next': $reply($rows("SELECT * FROM requests WHERE status='new' AND call_at IS NOT NULL ORDER BY call_at LIMIT 100"));
 case 'all': $reply($rows('SELECT * FROM requests WHERE kind=? ORDER BY created DESC',[$in['kind']]));
 case 'get': $reply($rows('SELECT * FROM requests WHERE id=?',[$in['id']])[0]??null);
 case 'delete': q('DELETE FROM requests WHERE id=?',[$in['id']]); $reply(true);
 case 'update': if(!in_array($in['status'],STATUS)) $reply(false); db()->exec('BEGIN IMMEDIATE');
  $r=$rows('SELECT * FROM requests WHERE id=?',[$in['id']])[0]??null; $ok=(bool)$r;
  if($r&&$r['status']=='cancelled'&&$in['status']!='cancelled'&&$r['callAt']){ $from=strtotime($r['callAt']); $to=$from+$r['callMins']*60;
   foreach(q("SELECT call_at,call_mins FROM requests WHERE id<>? AND call_at IS NOT NULL AND status<>'cancelled'",[$r['id']]) as $o){ $s=strtotime($o['call_at']); if($s<$to&&$s+$o['call_mins']*60>$from) $ok=false; } }
  if($ok) q('UPDATE requests SET status=?,note=? WHERE id=?',[$in['status'],$in['note'],$r['id']]);
  db()->exec('COMMIT'); $reply($ok);
}
out(404);
