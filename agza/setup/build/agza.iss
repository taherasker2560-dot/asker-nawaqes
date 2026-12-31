; ملف تسطيب أجزا (Inno Setup 6). بيتبني من build.ps1:  iscc /DAppVer=1.0.0 /DAppSrc=<فولدر النسخة> /O<مكان الناتج> agza.iss
; لليوزر نفسه (من غير صلاحية مدير)، في فولدر لوحده. الدفتر والأسرار والنسخ الاحتياطية بيتعملوا وقت التشغيل، فمابيتشالوش مع الإزالة
#ifndef AppVer
  #error AppVer
#endif
#ifndef AppSrc
  #error AppSrc
#endif
[Setup]
AppId={{7C1B1E64-3E0B-4B57-9C43-2F5A6B0E9A11}
AppName=أجزا
AppVersion={#AppVer}
AppVerName=أجزا {#AppVer}
AppPublisher=Agza
VersionInfoVersion={#AppVer}
VersionInfoDescription=Agza Setup
VersionInfoProductName=Agza
DefaultDirName={code:Root}
UsePreviousAppDir=yes
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableReadyPage=no
DisableWelcomePage=no
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
Compression=lzma2/max
SolidCompression=yes
LZMAUseSeparateProcess=yes
OutputBaseFilename=Agza-Setup
SetupIconFile=..\agza.ico
UninstallDisplayIcon={app}\Agza.exe
UninstallDisplayName=أجزا
WizardStyle=modern
CloseApplications=no
RestartApplications=no
ShowLanguageDialog=no

[Languages]
Name: "ar"; MessagesFile: "compiler:Default.isl,agza.isl"

[InstallDelete]
; نسخة أحدث فوق القديمة: ملفات البرنامج بتتبدل كلها، ومفيش ملف قديم بيفضل
Type: filesandordirs; Name: "{app}\web"

[Files]
Source: "{#AppSrc}\web\*"; DestDir: "{app}\web"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "{#AppSrc}\bin\*"; DestDir: "{app}\bin"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "{#AppSrc}\Agza.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#AppSrc}\Agza32.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autodesktop}\أجزا"; Filename: "{app}\Agza.exe"; WorkingDir: "{app}"
Name: "{autoprograms}\أجزا"; Filename: "{app}\Agza.exe"; WorkingDir: "{app}"

[Run]
Filename: "{app}\Agza.exe"; Description: "{cm:Open}"; Flags: postinstall nowait skipifsilent

[UninstallRun]
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File ""{app}\web\agza\setup\stop.ps1"" -RemoveTask -Force"; Flags: runhidden waituntilterminated; RunOnceId: "stop"

[UninstallDelete]
Type: filesandordirs; Name: "{app}\web"
Type: filesandordirs; Name: "{app}\browser"
; «تحديث البرنامج» من جوه بيبدّل الفولدرات دي بنفسه (update.ps1)
Type: filesandordirs; Name: "{app}\bin"
Type: filesandordirs; Name: "{app}\new"
Type: filesandordirs; Name: "{app}\old"

[CustomMessages]
ar.Open=افتح أجزا دلوقتي

[Code]
// D: لو هارد ثابت وينفع نكتب عليه (الويندوز لو اتعاد تسطيبه الدفتر بيفضل)، غير كده C:
function GetDriveType(Root: String): Cardinal; external 'GetDriveTypeW@kernel32.dll stdcall';
function CanWrite(Dir: String): Boolean;
var F: String;
begin
  Result := ForceDirectories(Dir);
  if not Result then exit;
  F := Dir + '\write.tmp';
  Result := SaveStringToFile(F, 'x', False);
  DeleteFile(F);
  RemoveDir(Dir);
end;
// والمساحة الفاضية عليه 10 جيجا أو أكتر، أو الدفتر عليه من قبل كده
function Roomy(Drive: String): Boolean;
var Free, Total: Int64;
begin
  Result := GetSpaceOnDisk64(Drive, Free, Total) and (Free > Int64(10) * 1024 * 1024 * 1024);
end;
function Root(Param: String): String;
begin
  if (GetDriveType('D:\') = 3) and (FileExists('D:\Agza\product.json') or Roomy('D:\')) and CanWrite('D:\Agza') then Result := 'D:\Agza'
  else Result := ExpandConstant('{sd}') + '\Agza';
end;

function Stop(Dir: String): Boolean;
var Code: Integer;
begin
  Result := True;
  if FileExists(Dir + '\product.json') and FileExists(Dir + '\web\agza\setup\stop.ps1') then
    Result := Exec(ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe'), '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + Dir + '\web\agza\setup\stop.ps1"', '', SW_HIDE, ewWaitUntilTerminated, Code) and (Code = 0);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var I: Integer;
begin
  Result := '';
  for I := 1 to Length(ExpandConstant('{app}')) do
    if Ord(ExpandConstant('{app}')[I]) > 127 then begin Result := 'اسم الفولدر لازم يكون إنجليزي: ' + ExpandConstant('{app}'); exit; end;
  if not CanWrite(ExpandConstant('{app}\logs')) then begin
    Result := 'مش مسموح بالكتابة في ' + ExpandConstant('{app}') + '. شغّل التسطيب من يوزر ليه صلاحية على الهارد ده.';
    exit;
  end;
  if not Stop(ExpandConstant('{app}')) then Result := 'فيه نقل داتا شغال دلوقتي على أجزا، أو البرنامج مش راضي يقف. استنى لما يخلص وجرّب تاني.';
end;
