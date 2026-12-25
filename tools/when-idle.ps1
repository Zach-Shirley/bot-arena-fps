# Runs tools/capture.ts once nobody has touched the PC for -Idle seconds, and closes it the moment somebody does.
param([string]$Url, [string]$Part = 'cases', [int]$Seconds = 125, [int]$Idle = 600, [int]$Wait = 3000)
Add-Type 'using System;using System.Runtime.InteropServices;public class Idle{[StructLayout(LayoutKind.Sequential)]public struct L{public uint s;public uint t;}[DllImport("user32.dll")]static extern bool GetLastInputInfo(ref L l);public static double S(){L l=new L();l.s=8;GetLastInputInfo(ref l);return ((uint)Environment.TickCount-l.t)/1000.0;}}'
$t = Get-Date; while ([Idle]::S() -lt $Idle) { if (((Get-Date) - $t).TotalSeconds -gt $Wait) { 'The PC was never idle long enough.'; exit 2 }; Start-Sleep 3 }
$t = Get-Date; "started $t"; $p = Start-Process node -ArgumentList "tools/capture.ts $Url $Part $Seconds" -NoNewWindow -PassThru; $null = $p.Handle
while (-not $p.HasExited) { if ([Idle]::S() -lt ((Get-Date) - $t).TotalSeconds) { taskkill /PID $p.Id /T /F | Out-Null; 'Stopped: somebody used the PC.'; exit 3 }; Start-Sleep -Milliseconds 250 }
exit $p.ExitCode
