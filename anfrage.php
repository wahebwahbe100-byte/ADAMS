<?php
declare(strict_types=1);
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
function antwort(int $status, array $data): never {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function ablehnen(int $status): never { antwort($status, ['ok'=>false]); }
$root = !empty($_SERVER['DOCUMENT_ROOT']) ? realpath($_SERVER['DOCUMENT_ROOT']) : false;
$priv = realpath(dirname(__DIR__).'/privat');
$host = strtolower($_SERVER['HTTP_HOST'] ?? '');
$https = in_array($_SERVER['HTTPS'] ?? '', ['1','on'],true);
$local = in_array(explode(':',$host)[0], ['127.0.0.1','localhost'],true);
// A private sibling directory remains optional for archiving enquiries.
$archive = $root && $priv && !str_starts_with($priv.'/',rtrim($root,'/').'/')
    && is_file($priv.'/config.php') && is_writable($priv) && !is_link($priv.'/anfragen');
$config = $archive ? require $priv.'/config.php' : [];
$to = 'luciano.rst05@icloud.com';
$from = $config['absender'] ?? (getenv('ADAMS_MAIL_FROM') ?: 'formular@adams-abbruchservice.de');
$ready = ($https || $local) && $root && function_exists('mail') && filter_var($from,FILTER_VALIDATE_EMAIL);
$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method==='GET' && isset($_GET['status'])) antwort(200,['ready'=>(bool)$ready]);
if ($method!=='POST') ablehnen(405);
if (!$ready) ablehnen(503);
if (isset($_SERVER['HTTP_ORIGIN']) && strtolower($_SERVER['HTTP_ORIGIN'])!==($https?'https://':'http://').$host) ablehnen(403);
if (isset($_SERVER['HTTP_SEC_FETCH_SITE']) && !in_array($_SERVER['HTTP_SEC_FETCH_SITE'], ['same-origin','none'],true)) ablehnen(403);
if ((int)($_SERVER['CONTENT_LENGTH']??0)>26000 || !empty($_FILES)) ablehnen(413);
if (($_POST['website']??'')!=='' || ($_POST['privacy']??null)!=='ja') ablehnen(422);
function feld(string $key,int $max,int $min=1):string {
    $s=$_POST[$key]??null;
    if(!is_string($s) || !preg_match('//u',$s)) ablehnen(422);
    $s=trim(str_replace("\r\n","\n",$s));
    $len=preg_match_all('/./us',$s);
    if($len<$min || $len>$max || str_contains($s,"\0") || ($key!=='message' && preg_match('/[\r\n]/',$s))) ablehnen(422);
    return $s;
}
$name=feld('name',90);
$email=feld('email',200);
$leistung=feld('service',60);
$ort=feld('city',100);
$text=feld('message',3500,5);
if(!in_array($leistung,['Abriss','Entsorgung','Entrümpelung','Hausauflösung','Mehrere Leistungen'],true)
   || !filter_var($email,FILTER_VALIDATE_EMAIL)) ablehnen(422);
umask(0077);
// Only counters are kept in the temporary directory. Never store messages there.
$stateDir = $priv;
if (!$archive) {
    $tmp = realpath(sys_get_temp_dir());
    if (!$tmp || str_starts_with($tmp.'/',rtrim($root,'/').'/')) ablehnen(503);
    $stateDir = $tmp.'/adams-rate-'.substr(hash('sha256',__DIR__),0,20);
    if (!is_dir($stateDir) && !@mkdir($stateDir,0700) && !is_dir($stateDir)) ablehnen(503);
    if (is_link($stateDir) || realpath($stateDir)!==$stateDir || (fileperms($stateDir)&0077)!==0) ablehnen(503);
    if (function_exists('posix_geteuid') && fileowner($stateDir)!==posix_geteuid()) ablehnen(503);
}
if (is_link($stateDir.'/limit.json')) ablehnen(503);
$limiter=fopen($stateDir.'/limit.json','c+');
if(!$limiter || !flock($limiter,LOCK_EX)) ablehnen(503);
$now=time();
$state=json_decode(stream_get_contents($limiter), true) ?: [];
$state=array_filter($state, static fn($t)=>$t['until']>$now);
$bucket=hash('sha256',($_SERVER['REMOTE_ADDR']??'unknown').gmdate('YmdH'));
$state[$bucket]??=['count'=>0,'until'=>$now+600];
if($state[$bucket]['count']>=10 || count($state)>1500) ablehnen(429);
$state[$bucket]['count']++;
rewind($limiter);ftruncate($limiter,0);fwrite($limiter,json_encode($state));fflush($limiter);flock($limiter,LOCK_UN);fclose($limiter);
$ref='AA-'.gmdate('ymd').'-'.strtoupper(bin2hex(random_bytes(5)));
$entry=['Vorgang'=>$ref,'Eingang'=>gmdate('c'),'Leistung'=>$leistung,'Name'=>$name,'E-Mail'=>$email,'Einsatzort'=>$ort,'Nachricht'=>$text,'Datenschutzhinweis'=>'zur Kenntnis genommen'];
if ($archive) {
    $folder=$priv.'/anfragen';
    if (!is_dir($folder) && !@mkdir($folder,0700) && !is_dir($folder)) ablehnen(503);
    if (realpath($folder)!==$folder) ablehnen(503);
    $json=json_encode($entry,JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR);
    $file=$folder.'/'.$ref.'.json';
    if(file_put_contents($file.'.tmp',$json,LOCK_EX)!==strlen($json) || !rename($file.'.tmp',$file)) ablehnen(503);
}
$html='<div style="font:16px Arial;color:#161719;max-width:680px"><h2 style="padding:18px;background:#ffbf00">ADAMS ABBRUCH</h2><table style="width:100%;border-collapse:collapse">';
foreach($entry as $k=>$v){
    $html.='<tr><th style="padding:10px;text-align:left;border-bottom:1px solid #ddd">'.htmlspecialchars($k).'</th><td style="padding:10px;border-bottom:1px solid #ddd">'.nl2br(htmlspecialchars($v,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8')).'</td></tr>';
}
$html.='</table></div>';
$sent=@mail($to,'ADAMS ABBRUCH | Anfrage '.$ref,$html,['From'=>$from,'Reply-To'=>$email,'MIME-Version'=>'1.0','Content-Type'=>'text/html; charset=UTF-8']);
if (!$sent) {
    error_log('ADAMS Mailversand nicht bestaetigt '.$ref);
    ablehnen(503);
}
antwort(201,['ok'=>true,'reference'=>$ref]);
