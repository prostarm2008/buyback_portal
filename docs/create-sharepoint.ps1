# Creates the SharePoint lists and library for the Buyback portal 2.0 (optional – the same can be done by hand,
# see docs/SETUP.md section 2).
# Needs PnP.PowerShell 2.x:  Install-Module PnP.PowerShell -Scope CurrentUser
# PnP needs an Entra ID app registration of your own for -Interactive sign-in (pass its client ID).
param(
  [string]$SiteUrl = "https://prostarminfosys.sharepoint.com/sites/buyback",
  [Parameter(Mandatory = $true)][string]$ClientId,
  [switch]$WithMirror
)
Connect-PnPOnline -Url $SiteUrl -Interactive -ClientId $ClientId

function Add-List($title) {
  if (-not (Get-PnPList -Identity $title -ErrorAction SilentlyContinue)) { New-PnPList -Title $title -Template GenericList -OnQuickLaunch:$false | Out-Null }
}
function Add-Col($list, $name, $type) {
  if (-not (Get-PnPField -List $list -Identity $name -ErrorAction SilentlyContinue)) {
    if ($type -eq 'Note') { Add-PnPFieldFromXml -List $list -FieldXml "<Field Type='Note' Name='$name' StaticName='$name' DisplayName='$name' RichText='FALSE' NumLines='6' />" | Out-Null }
    else { Add-PnPField -List $list -DisplayName $name -InternalName $name -Type $type -AddToDefaultView | Out-Null }
  }
}

Add-List "BB_ChangeSets"
Add-Col "BB_ChangeSets" "Seq" Number; Add-Col "BB_ChangeSets" "Data" Note; Add-Col "BB_ChangeSets" "UserID" Text
Set-PnPField -List "BB_ChangeSets" -Identity "Seq" -Values @{ Indexed = $true }
Set-PnPField -List "BB_ChangeSets" -Identity "Title" -Values @{ Indexed = $true }

Add-List "BB_Control"
Add-Col "BB_Control" "BaseSeq" Number; Add-Col "BB_Control" "NextSeq" Number; Add-Col "BB_Control" "Data" Note

Add-List "BB_Credentials"
Add-Col "BB_Credentials" "Data" Note
Set-PnPField -List "BB_Credentials" -Identity "Title" -Values @{ Indexed = $true }
Set-PnPList -Identity "BB_Credentials" -BreakRoleInheritance -CopyRoleAssignments:$false -ClearSubscopes | Out-Null

if ($WithMirror) {
  Add-List "BB_Mirror"
  Add-Col "BB_Mirror" "RecordType" Text; Add-Col "BB_Mirror" "Branch" Text; Add-Col "BB_Mirror" "RecordDate" DateTime
  Add-Col "BB_Mirror" "Status" Text; Add-Col "BB_Mirror" "Data" Note
  Set-PnPField -List "BB_Mirror" -Identity "Title" -Values @{ Indexed = $true }
}

if (-not (Get-PnPList -Identity "BB Files" -ErrorAction SilentlyContinue)) { New-PnPList -Title "BB Files" -Url "BB Files" -Template DocumentLibrary | Out-Null }
Add-PnPFolder -Name "Data" -Folder "BB Files" -ErrorAction SilentlyContinue | Out-Null
Add-PnPFolder -Name "Photos" -Folder "BB Files" -ErrorAction SilentlyContinue | Out-Null

Write-Host "Done. Now: give BB_Credentials, BB_ChangeSets, BB_Control and the folder 'BB Files/Data' to the flow account only,"
Write-Host "and upload users.json to 'BB Files/Data'. See docs/SETUP.md."
