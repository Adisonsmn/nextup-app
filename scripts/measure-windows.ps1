# Run in PowerShell 7.4+ from the project root against the release executable.
# Isolates browser traffic and profile. This does not disable the host network.
$ErrorActionPreference='Stop'
$exe=(Resolve-Path 'src-tauri/target/release/nextup.exe').Path
$profile=Join-Path $env:TEMP ('NextUp-smoke-'+[guid]::NewGuid())
$envs=@{WEBVIEW2_USER_DATA_FOLDER=$profile;WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE tauri.localhost" --proxy-server=127.0.0.1:1 --proxy-bypass-list=tauri.localhost --force-renderer-accessibility'}
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
function Measure-NextUpTree($root){
 $ids=@($root)
 $items=@(Get-Process msedgewebview2 -ErrorAction SilentlyContinue)
 do{
 $count=$ids.Count
 foreach($item in $items){if($item.Id -notin $ids -and $item.Parent.Id -in $ids){$ids+=$item.Id}}
 }while($ids.Count -gt $count)
 $procs=Get-Process -Id $ids -ErrorAction SilentlyContinue
 [pscustomobject]@{Processes=$ids.Count;MemoryMB=[math]::Round(($procs|Measure-Object PrivateMemorySize64 -Sum).Sum / 1mb,1);CPU=($procs|Measure-Object CPU -Sum).Sum}
}
$watch=[Diagnostics.Stopwatch]::StartNew()
$app=Start-Process -FilePath $exe -Environment $envs -PassThru
try{
 do{Start-Sleep -Milliseconds 100;$app.Refresh()}while(!$app.MainWindowHandle -and !$app.HasExited -and $watch.Elapsed.TotalSeconds -lt 20)
 if(!$app.MainWindowHandle){throw "window unavailable $($app.ExitCode)"}
 "Window ms "+$watch.ElapsedMilliseconds
 $filter=[Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ControlTypeProperty,[Windows.Automation.ControlType]::Button)
 do{
   Start-Sleep -Milliseconds 150
   $app.Refresh()
   if(!$app.MainWindowHandle){continue}
   $root=[Windows.Automation.AutomationElement]::FromHandle($app.MainWindowHandle)
   $button=$root.FindAll([Windows.Automation.TreeScope]::Descendants,$filter) | Where-Object {$_.Current.Name -eq 'Quick Add'} | Select-Object -First 1
 }while(!$button -and $watch.Elapsed.TotalSeconds -lt 25)
 "Control ms "+$watch.ElapsedMilliseconds
 if(!$button){throw 'Quick Add missing'}
 $button.SetFocus()
 "Keyboard focus "+$button.Current.HasKeyboardFocus
 $links=$root.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ControlTypeProperty,[Windows.Automation.ControlType]::Hyperlink))
 $names=@($links|ForEach-Object {$_.Current.Name})
 $names
 foreach($name in @('Today','Tasks','Projects','Goals','Ideas','Focus Mode','Insights','Lab Assistant','Trash','Settings')){
    if($name -notin $names){throw "Missing navigation control: $name"}
 }
 Start-Sleep -Seconds 10
 $start=Measure-NextUpTree $app.Id
 $now=$watch.Elapsed.TotalSeconds
 Start-Sleep -Seconds 30
 $end=Measure-NextUpTree $app.Id
 $start;$end
 "CPU percent "+[math]::Round(100*($end.CPU-$start.CPU)/($watch.Elapsed.TotalSeconds-$now)/[Environment]::ProcessorCount,3)
}finally{if(!$app.HasExited){$app.CloseMainWindow()}}
