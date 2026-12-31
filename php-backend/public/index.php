<?php

require __DIR__.'/../app/core.php';

$path=parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH); header('Cache-Control: no-store');

function out(int $s,array $b=[]){ http_response_code($s); header('Content-Type: application/json'); echo json_encode((object)$b); exit; }



if(str_starts_with($path,'/internal/')) require __DIR__.'/../app/internal.php';
if($path=='/api/calls') out(200,['zone'=>setting('plan')['zone'],'days'=>freeDays()]);
if(preg_match('#^/api/forms/(nurse|patient)$#',$path,$m)) out(200,setting("form:$m[1]"));
if(!preg_match('#^/api/join/(nurse|patient)$#',$path,$m)) out(404);



$kind=$m[1]; if($_SERVER['REQUEST_METHOD']!='POST') out(405);
if(!str_starts_with($_SERVER['CONTENT_TYPE']??'','application/json')) out(415);
if(tooMany('join',8,10)) out(429);

$def=setting("form:$kind"); $plan=setting('plan'); if(!$def['on']) out(403);
$raw=file_get_contents('php://input',false,null,0,200001); if(strlen($raw)>200000) out(413);
$b=json_decode($raw,true); if(!is_array($b['answers']??null)) out(400);
if(!empty($b['website'])) out(200,['call'=>null]);
[$errors,$kept]=checkForm($def,$b['answers'],(new DateTime('now',new DateTimeZone($plan['zone'])))->format('Y-m-d'));
$call=$def['booking']!='off'&&is_string($b['call']??null)?$b['call']:null;
if($def['booking']=='must'&&!$call&&freeDays()) $errors['call']='Please choose a time for your call';
if($errors) out(422,['errors'=>$errors]);
$by=array_column($kept,'value','id'); $ph='';
foreach($kept as $k) if($k['type']=='phone'){ $ph=$k['value']; break; }
db()->exec('BEGIN IMMEDIATE');
if($call&&!in_array($call,array_merge([],...array_column(freeDays(),'times')),true)){ db()->exec('ROLLBACK'); out(409,['days'=>freeDays()]); }
q('INSERT INTO requests(id,kind,created,name,phone,answers,call_at,call_mins) VALUES(?,?,?,?,?,?,?,?)',[bin2hex(random_bytes(16)),$kind,gmdate(ISO),$by['name']??'No name',$ph,json_encode($kept),$call,$call?$plan['length']:null]);
db()->exec('COMMIT'); out(200,['call'=>$call,'phone'=>$ph]);
