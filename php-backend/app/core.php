<?php
const STATUS=['new','called','missed','cancelled']; const ISO='Y-m-d\TH:i:s.000\Z';
function db(): PDO { static $d; if($d) return $d;
 $dir=getenv('DATA_DIR')?:__DIR__.'/../data'; if(!is_dir($dir)) mkdir($dir,0700,true);
 $d=new PDO("sqlite:$dir/phoenix.db",null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
 $d->exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS requests(id TEXT PRIMARY KEY,kind TEXT NOT NULL,created TEXT NOT NULL,name TEXT NOT NULL,phone TEXT NOT NULL,answers TEXT NOT NULL,call_at TEXT,call_mins INTEGER,status TEXT NOT NULL DEFAULT 'new',note TEXT NOT NULL DEFAULT '');
 CREATE UNIQUE INDEX IF NOT EXISTS one_call ON requests(call_at) WHERE call_at IS NOT NULL AND status<>'cancelled';
 CREATE TABLE IF NOT EXISTS hits(who TEXT,at INTEGER);"); return $d; }
function q(string $sql,array $a=[]): PDOStatement { $s=db()->prepare($sql); $s->execute($a); return $s; }
function setting(string $k): array { $v=q('SELECT value FROM settings WHERE key=?',[$k])->fetchColumn();
 if($v) return json_decode($v,true); $d=json_decode(file_get_contents(__DIR__.'/defaults.json'),true); return $d[str_replace('form:','',$k)]; }

function tooMany(string $what,int $n,int $min): bool { $ip=$_SERVER['REMOTE_ADDR']??''; if(in_array($ip,['127.0.0.1','::1',$_SERVER['SERVER_ADDR']??''])&&!empty($_SERVER['HTTP_X_FORWARDED_FOR'])){ $l=explode(',',$_SERVER['HTTP_X_FORWARDED_FOR']); $ip=trim(end($l)); } $w=$what.':'.$ip;
 function freeDays(): array { $p=setting('plan'); $z=new DateTimeZone($p['zone']); $now=time(); $len=$p['length']*60; $out=[];
 $busy=q("SELECT call_at,call_mins FROM requests WHERE call_at>? AND status<>'cancelled'",[gmdate(ISO,$now-86400)])->fetchAll();
 $first=new DateTimeImmutable('today',$z);
 for($i=0;$i<=$p['ahead'];$i++){ $date=$first->modify("+$i day"); $day=$date->format('Y-m-d'); if(in_array($day,$p['off'])) continue;
  $ranges=$p['week'][(int)$date->format('w')]; sort($ranges); $times=[];
  foreach($ranges as $r){ [$h,$m]=explode(':',$r['from']); [$H,$M]=explode(':',$r['to']);
   for($x=$h*60+$m;$x+$p['length']<=$H*60+$M;$x+=$p['length']){
    $clock=sprintf('%02d:%02d',intdiv($x,60),$x%60); $t=new DateTimeImmutable("$day $clock",$z);
    if($t->format('H:i')!==$clock) continue; $s=$t->getTimestamp(); if($s<$now+$p['notice']*3600) continue;
    foreach($busy as $b){ $a=strtotime($b['call_at']); if($s<$a+$b['call_mins']*60 && $s+$len>$a) continue 2; }
    $times[]=gmdate(ISO,$s); } }
  if($times) $out[]=['day'=>$day,'times'=>$times]; }
 return $out; }
function phone(string $v,bool $us): ?string { if(!preg_match('/^\+?[\d\s().-]+$/',$v)) return null;
 $d=preg_replace('/\D/','',$v); $n=strlen($d)==11&&$d[0]=='1'?substr($d,1):$d; $abroad=$v[0]=='+'&&($d[0]??'')!='1';
 if(!$abroad&&preg_match('/^([2-9]\d\d)([2-9]\d\d)(\d{4})$/',$n,$m)) return "($m[1]) $m[2]-$m[3]";
 return !$us&&strlen($d)>=7&&strlen($d)<=15?($v[0]=='+'?"+$d":$d):null; }
function checkField(array $f,$raw,string $today): array {
 $t=$f['type']; $need=fn($s)=>$f['needText']?:$s; $bad=fn($s)=>$f['badText']?:$s;
 if($t=='note') return ['',null];
 if($t=='agree') return $raw===true?['Yes',null]:['',$f['required']?$need('Please tick this box to go on'):null];
 if($t=='checks'){ $v=is_array($raw)?array_values(array_filter($f['options'],fn($o)=>in_array($o,$raw,true))):[];
  if(!$v) return [$v,$f['required']?$need('Please choose at least one'):null];
  if($f['minPick']&&count($v)<$f['minPick']) return [$v,$bad("Please choose at least {$f['minPick']}")];
  if($f['maxPick']&&count($v)>$f['maxPick']) return [$v,$bad("Please choose at most {$f['maxPick']}")]; return [$v,null]; }
 $v=is_string($raw)?mb_substr(trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/','',str_replace("\r",'',$raw))),0,5000):'';
 $choice=$t=='select'||$t=='radio';
 if($v==='') return ['',$f['required']?$need($choice?'Please choose one':'Please fill this in'):null];
 if($choice) return in_array($v,$f['options'],true)?[$v,null]:['',$need('Please choose one')];
 if($t=='email') return [$v,filter_var($v,FILTER_VALIDATE_EMAIL)?null:$bad('Please check the email address')];
 if($t=='phone'){ $p=phone($v,$f['us']); return [$p??$v,$p?null:$bad('Please check the phone number')]; }
 if($t=='number'){ if(!preg_match('/^-?\d+(\.\d+)?$/',$v)) return [$v,$bad('Please enter a number')]; $n=$v+0;
  if($f['whole']&&floor($n)!=$n) return [$v,$bad('Please enter a whole number')];
  if($f['min']!==null&&$n<$f['min']) return [$v,$bad("Please enter {$f['min']} or more")];
  if($f['max']!==null&&$n>$f['max']) return [$v,$bad("Please enter {$f['max']} or less")]; return [(string)$n,null]; }
 if($t=='date'){ $d=DateTime::createFromFormat('!Y-m-d',$v);
  if(!$d||$d->format('Y-m-d')!==$v||$v<'1900'||$v>'2200') return [$v,$bad('Please enter a full date')];
  if($f['when']=='past'&&$v>$today) return [$v,$bad('This date is in the future')];
  if($f['when']=='future'&&$v<$today) return [$v,$bad('This date has passed')];
  if($f['minAge']!==null&&($v>$today||$d->diff(new DateTime($today))->y<$f['minAge'])) return [$v,$bad("You need to be at least {$f['minAge']} years old")];
  return [$v,null]; }
 $len=mb_strlen($v); $max=$f['maxLength']??($t=='long'?4000:300);
 if($f['minLength']&&$len<$f['minLength']) return [$v,$bad("Please write at least {$f['minLength']} characters")];
 if($len>$max) return [$v,$bad("Please write at most $max characters")];
 $rules=['letters'=>['/^[\p{L}\p{M}][\p{L}\p{M}\s.\'’-]*$/u','Please use letters only'],'digits'=>['/^\d+$/','Please use numbers only'],'zip'=>['/^\d{5}(-\d{4})?$/','Please enter a ZIP code like 08904'],'code'=>['/^[A-Za-z0-9-]+$/','Please use letters and numbers only']];
 $r=$t=='text'?($rules[$f['format']]??null):null; return [$v,$r&&!preg_match($r[0],$v)?$bad($r[1]):null]; }
function checkForm(array $def,array $a,string $today): array { $errors=[]; $kept=[]; $there=[];
 foreach($def['fields'] as $f){ if($s=$f['showIf']){ if(empty($there[$s['field']])) continue; $v=$a[$s['field']]??null;
   if(!($v===true?$s['is']=='Yes':(is_array($v)?in_array($s['is'],$v,true):$v===$s['is']))) continue; }
  $there[$f['id']]=true; [$v,$p]=checkField($f,$a[$f['id']]??null,$today);
  if($p) $errors[$f['id']]=$p; elseif($v!==''&&$v!==[]) $kept[]=['id'=>$f['id'],'label'=>$f['label'],'type'=>$f['type'],'value'=>$v]; }
 return [$errors,$kept]; }
