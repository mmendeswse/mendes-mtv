@echo off
rem  MENDES MTV - converte o som dos videos para AAC, que o navegador toca.
rem  Dois cliques abrem a escolha da pasta. Nada e apagado: cada copia fica ao lado do original.
rem  E um arquivo de texto: abra no Bloco de Notas para ler tudo o que ele faz.
title MENDES MTV - converter som
chcp 65001 >nul
set "MTV_ARQUIVO=%~f0"
set "MTV_PASTA=%~1"
powershell -NoProfile -STA -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:MTV_ARQUIVO,[Text.Encoding]::UTF8); & ([scriptblock]::Create($t.Substring($t.LastIndexOf('#INICIO'))))"
echo.
pause
exit /b
#INICIO
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$dados = Join-Path $env:LOCALAPPDATA 'MENDES MTV'
$videos = '.mkv', '.mp4', '.m4v', '.mov', '.ts', '.m2ts', '.webm'
$somQueToca = 'aac', 'mp3', 'opus', 'vorbis', 'flac'
$imagemQueToca = 'h264', 'hevc', 'vp8', 'vp9', 'av1'

function Buscar-FFmpeg {
  $exe = Join-Path $dados 'ffmpeg.exe'
  if ((Test-Path -LiteralPath $exe) -and (Test-Path -LiteralPath (Join-Path $dados 'ffprobe.exe'))) { return }
  Write-Host 'Primeira vez: baixando o FFmpeg, que faz a conversão. Pode levar alguns minutos.'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $nome = 'ffmpeg-master-latest-win64-lgpl.zip'
  $base = 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/'
  [void](New-Item -ItemType Directory -Force -Path $dados)
  $zip = Join-Path $dados $nome
  $lista = Join-Path $dados 'checksums.sha256'
  Invoke-WebRequest -UseBasicParsing -Uri ($base + 'checksums.sha256') -OutFile $lista
  Invoke-WebRequest -UseBasicParsing -Uri ($base + $nome) -OutFile $zip
  $linha = Get-Content -LiteralPath $lista | Where-Object { $_ -match ('^([0-9a-fA-F]{64})\s+\*?' + [regex]::Escape($nome) + '$') } | Select-Object -First 1
  if (-not $linha -or (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $linha.Substring(0, 64)) {
    Remove-Item -LiteralPath $zip
    throw 'O FFmpeg baixado não confere com o original. Tente de novo.'
  }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $z = [IO.Compression.ZipFile]::OpenRead($zip)
  try {
    foreach ($e in $z.Entries) {
      if ($e.Name -eq 'ffmpeg.exe' -or $e.Name -eq 'ffprobe.exe') { [IO.Compression.ZipFileExtensions]::ExtractToFile($e, (Join-Path $dados $e.Name), $true) }
    }
  } finally { $z.Dispose() }
  Remove-Item -LiteralPath $zip, $lista
}

function Escolher-Pasta {
  if ($env:MTV_PASTA -and (Test-Path -LiteralPath $env:MTV_PASTA -PathType Container)) { return $env:MTV_PASTA }
  Add-Type -AssemblyName System.Windows.Forms
  $d = New-Object System.Windows.Forms.FolderBrowserDialog
  $d.Description = 'Escolha a pasta dos filmes e das séries'
  $d.ShowNewFolderButton = $false
  $memoria = Join-Path $dados 'pasta.txt'
  if (Test-Path -LiteralPath $memoria) { $d.SelectedPath = [IO.File]::ReadAllText($memoria) }
  $janela = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }
  if ($d.ShowDialog($janela) -ne 'OK') { return $null }
  [void](New-Item -ItemType Directory -Force -Path $dados)
  [IO.File]::WriteAllText($memoria, $d.SelectedPath)
  return $d.SelectedPath
}

# Só a primeira trilha de som conta: é a que o navegador toca.
function Ler-Codec($arquivo, $trilha) {
  $ErrorActionPreference = 'SilentlyContinue'   # aviso do ffprobe não interrompe tudo
  $r = & $script:ffprobe -v error -select_streams $trilha -show_entries stream=codec_name -of default=nk=1:nw=1 $arquivo 2>$null
  return [string]($r | Select-Object -First 1)
}

function Principal {
  Write-Host 'MENDES MTV - converter o som dos vídeos para AAC' -ForegroundColor Yellow
  Write-Host 'A imagem não muda e os originais não são apagados.'
  Write-Host ''
  $pasta = Escolher-Pasta
  if (-not $pasta) { Write-Host 'Nenhuma pasta escolhida.'; return }
  if ($env:MTV_FFMPEG) { $script:ffmpeg = $env:MTV_FFMPEG; $script:ffprobe = $env:MTV_FFPROBE }
  else { Buscar-FFmpeg; $script:ffmpeg = Join-Path $dados 'ffmpeg.exe'; $script:ffprobe = Join-Path $dados 'ffprobe.exe' }

  Write-Host "Procurando vídeos em $pasta"
  $todos = @(Get-ChildItem -LiteralPath $pasta -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $videos -contains $_.Extension.ToLower() })
  $fila = @(); $prontos = 0; $semImagem = 0; $n = 0
  foreach ($a in $todos) {
    $n++; Write-Host -NoNewline ("`rConferindo {0} de {1}   " -f $n, $todos.Count)
    if ($a.BaseName.EndsWith(' [AAC]')) { continue }
    if ('.mp4', '.m4v', '.mov' -contains $a.Extension.ToLower()) { $ext = 'mp4' } else { $ext = 'mkv' }
    $copia = Join-Path $a.DirectoryName ($a.BaseName + ' [AAC].' + $ext)
    if ((Test-Path -LiteralPath $copia) -and (Get-Item -LiteralPath $copia).Length -gt 0) { $prontos++; continue }
    $som = Ler-Codec $a.FullName 'a:0'
    if (-not $som -or $somQueToca -contains $som) { continue }
    if ($imagemQueToca -notcontains (Ler-Codec $a.FullName 'V:0')) { $semImagem++; continue }
    $fila += [pscustomobject]@{ Arquivo = $a; Copia = $copia; Ext = $ext; Som = $som }
  }
  Write-Host ''
  if ($prontos) { Write-Host "$prontos já tinham cópia convertida." }
  if ($semImagem) { Write-Host "$semImagem ficaram de fora: o navegador também não toca a imagem deles. Use o VLC." }
  if (-not $fila.Count) { Write-Host 'Nada para converter.' -ForegroundColor Green; return }

  $total = ($fila | ForEach-Object { $_.Arquivo.Length } | Measure-Object -Sum).Sum
  Write-Host ("{0} vídeos para converter. As cópias ocupam até {1:N1} GB." -f $fila.Count, ($total / 1GB)) -ForegroundColor Yellow
  if (-not $env:MTV_SEM_PERGUNTA) {
    $r = Read-Host 'Aperte Enter para começar, ou digite N para sair'
    if ($r -match '^\s*n') { return }
  }
  $feitos = 0; $erros = @(); $n = 0
  foreach ($x in $fila) {
    $n++; $a = $x.Arquivo
    Write-Host ''
    Write-Host ("[{0} de {1}] {2}" -f $n, $fila.Count, $a.Name) -ForegroundColor Cyan
    $livre = $null
    try { $livre = (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($a.FullName))).AvailableFreeSpace } catch { }
    if ($null -ne $livre -and $livre -lt $a.Length + 200MB) { Write-Host 'O HD não tem espaço para mais cópias. Parei aqui.' -ForegroundColor Red; break }
    # grava com nome provisório; só vira cópia de verdade quando termina
    $parcial = $x.Copia + '.parcial'
    if ($x.Ext -eq 'mp4') { $formato = @('-movflags', '+faststart', '-f', 'mp4'); $mais = @() }
    else { $formato = @('-f', 'matroska'); $mais = @('-map', '0:s?', '-map', '0:t?') }
    $op = @('-hide_banner', '-loglevel', 'error', '-stats', '-nostdin', '-y', '-i', $a.FullName, '-map', '0:V:0', '-map', '0:a') + $mais + @('-c', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ac', '2') + $formato + @($parcial)
    & $script:ffmpeg @op
    if ($LASTEXITCODE -eq 0 -and (Test-Path -LiteralPath $parcial) -and (Get-Item -LiteralPath $parcial).Length -gt 0) {
      if (Test-Path -LiteralPath $x.Copia) { Remove-Item -LiteralPath $x.Copia }   # só existe aqui se estiver vazia
      [IO.File]::Move($parcial, $x.Copia); $feitos++
    } else {
      if (Test-Path -LiteralPath $parcial) { Remove-Item -LiteralPath $parcial }
      $erros += $a.FullName; Write-Host 'Não consegui converter este.' -ForegroundColor Red
    }
  }
  Write-Host ''
  Write-Host "Pronto: $feitos convertidos." -ForegroundColor Green
  if ($erros.Count) { Write-Host 'Com erro:' -ForegroundColor Red; $erros | ForEach-Object { Write-Host "  $_" } }
  Write-Host 'No MENDES MTV, abra a engrenagem e aperte "Procurar novidades".'
}

try { Principal } catch { Write-Host ''; Write-Host ("Parei: " + $_.Exception.Message) -ForegroundColor Red }
