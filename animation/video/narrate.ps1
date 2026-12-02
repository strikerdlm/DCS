param([Parameter(Mandatory=$true)][string]$Scratch, [string]$ScriptName = "script.json")
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Speech
$scriptData = Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot $ScriptName) | ConvertFrom-Json
$null = New-Item -ItemType Directory -Path $Scratch -Force
$speech = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
    $speech.SelectVoice("Microsoft Zira Desktop")
    $speech.Rate = 1
    $cueNumber = 0
    foreach ($chapter in $scriptData) {
        foreach ($cue in $chapter.cues) {
            $filename = Join-Path $Scratch ("voice-{0:D2}.wav" -f $cueNumber)
            $speech.SetOutputToWaveFile($filename)
            $speech.Speak($cue)
            $speech.SetOutputToNull()
            $cueNumber++
        }
    }
} finally {
    $speech.Dispose()
}
Write-Output "Created $cueNumber English voice cues."
