; HOME SECURITY Desktop — instalator Inno Setup.
; Najpierw opublikuj aplikację do ..\publish-installer, następnie uruchom ISCC
; na tym pliku. Instalator pokazuje stronę wyboru katalogu i nie usuwa danych
; użytkownika z %LOCALAPPDATA%\HomeSecurityDesktop podczas odinstalowania.

#define AppName "HOME SECURITY Desktop"
#define AppVersion "1.4.170"
#define AppPublisher "HOME SECURITY"
#define AppExeName "HomeSecurityDesktop.exe"
#define PublishDir "..\publish-1.4.170"
#if !FileExists(PublishDir + "\Agent\" + AppVersion + "\HomeSecurityAgent.exe")
  #error "Run build-release.ps1 first: native agent is required."
#endif

[Setup]
AppId={{6CC3B91C-0337-42B3-BAF8-B1AE10A5B1B8}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#AppPublisher}
DefaultDirName={localappdata}\Programs\Home Security
DisableDirPage=no
UsePreviousAppDir=yes
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
CloseApplications=no
RestartApplications=no
PrivilegesRequiredOverridesAllowed=dialog
OutputDir=..\installer-output
OutputBaseFilename=HOME-SECURITY-Desktop-Setup-{#AppVersion}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
WizardImageFile=brand\wizard.bmp
WizardSmallImageFile=brand\wizard-small.bmp
SetupIconFile=brand\home-security.ico
UninstallDisplayIcon={app}\{#AppExeName}
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayName={#AppName}

[Languages]
Name: "polish"; MessagesFile: "compiler:Languages\Polish.isl"

[Files]
Source: "{#PublishDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExeName}"; WorkingDir: "{app}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExeName}"; WorkingDir: "{app}"; Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "Utwórz skrót na pulpicie"; GroupDescription: "Skróty:"; Flags: unchecked

[Run]
Filename: "{app}\{#AppExeName}"; Description: "Uruchom {#AppName}"; Flags: nowait postinstall skipifsilent unchecked

[Code]
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ExitCode, I: Integer;
  Output: TExecOutput;
begin
  // Check only, never close the desktop process or restart the recorder.
  NeedsRestart := False;
  Result := 'Nie udało się sprawdzić, czy HOME SECURITY Desktop jest zamknięty. Instalacja nie zmieniła plików.';
  try
    if not ExecAndCaptureOutput(ExpandConstant('{sys}\tasklist.exe'),
      '/FO CSV /NH /FI "IMAGENAME eq HomeSecurityDesktop.exe"',
      '', SW_HIDE, ewWaitUntilTerminated, ExitCode, Output) then Exit;
    if (ExitCode <> 0) or Output.Error or (GetArrayLength(Output.StdOut) = 0) then Exit;
    for I := 0 to GetArrayLength(Output.StdOut) - 1 do
      if Pos('"homesecuritydesktop.exe",', Lowercase(Trim(Output.StdOut[I]))) = 1 then
      begin
        Log('Installation paused because HOME SECURITY Desktop is running.');
        Result := 'HOME SECURITY Desktop jest uruchomiony. Zakończ nagrywanie, poczekaj na zapis, zamknij program normalnie i uruchom instalator ponownie.';
        Exit;
      end;
    Result := '';
  except
    Log(GetExceptionMessage);
  end;
end;

procedure InitializeWizard;
begin
  WizardForm.Font.Name := 'Segoe UI';
  WizardForm.Color := $100D0C;
  WizardForm.MainPanel.Color := $1E1917;
  WizardForm.WizardSmallBitmapImage.BackColor := $1E1917;
  WizardForm.PageNameLabel.Font.Color := $F6F4F3;
  WizardForm.PageDescriptionLabel.Font.Color := $C5BAAF;
  WizardForm.WelcomeLabel1.Font.Color := $4429DC;
  WizardForm.FinishedHeadingLabel.Font.Color := $4429DC;
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if CurPageID = wpSelectDir then
    WizardForm.DirEdit.Hint := 'Tu zostaną zainstalowane pliki programu. Dane i nagrania są przechowywane osobno w profilu użytkownika.';
end;
