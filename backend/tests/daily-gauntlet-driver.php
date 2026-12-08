<?php
declare(strict_types=1);
spl_autoload_register(static function(string $class):void{$prefix='SparowType'.chr(92);if(!str_starts_with($class,$prefix))return;$name=substr($class,strlen($prefix));if(preg_match('/^[A-Za-z][A-Za-z0-9]*$/D',$name))require_once dirname(__DIR__).'/src/'.$name.'.php';if(preg_match('/^Metrics\\\\[A-Za-z]+$/D',$name))require_once dirname(__DIR__).'/src/'.str_replace(chr(92),'/',$name).'.php';});
$input=json_decode(stream_get_contents(STDIN),true,512,JSON_THROW_ON_ERROR);$output=[];
foreach($input as $case){try{
    if(isset($case['challenge'])){$value=SparowType\DailyGauntletRules::challenge($case['challenge'],$case['secret']??'');}
    elseif(isset($case['score'])){$value=SparowType\DailyGauntletRules::score(...$case['score']);}
    else{$challenge=SparowType\DailyGauntletRules::challenge($case['date'],$case['secret']??'');$result=SparowType\DailyGauntletRules::verify(new SparowType\SessionValidator(),$challenge,$case['candidate']);$value=['score'=>$result['score'],'completedWords'=>$result['completedWords'],'wpm'=>$result['metrics']['wpm'],'inputAccuracy'=>$result['metrics']['inputAccuracy'],'status'=>$result['plausibility']['status']??null];}
    $output[]=['value'=>$value];
}catch(Throwable $error){$output[]=['error'=>$error->getMessage(),...($error instanceof SparowType\ApiException?['errorCode'=>$error->errorCode]:[])];}}
echo json_encode($output,JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT);
