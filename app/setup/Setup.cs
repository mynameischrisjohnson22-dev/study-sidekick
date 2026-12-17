using System;
using System.IO;
using System.Reflection;
using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Markup;
using System.ComponentModel;
using System.Windows.Threading;
using Forms=System.Windows.Forms;
class Setup {
 static Window w;
 static bool busy,done,preview;
 static string dest,exe;
 static DispatcherTimer timer=new DispatcherTimer();
 static T Get<T>(string name) where T:class{return (T)w.FindName(name);}
 static Button Btn(string n){return Get<Button>(n);}
 static void Text(string n,string s){Get<TextBlock>(n).Text=s;}
 static Stream Resource(string name){return Assembly.GetExecutingAssembly().GetManifestResourceStream(name);}
 static void Choose(string path){
  dest=path;
  exe=Path.Combine(dest,"Study Sidekick.exe");
  Text("Folder",path);Get<TextBlock>("Folder").ToolTip=path;
  try{
   long free=new DriveInfo(Path.GetPathRoot(dest)).AvailableFreeSpace;
   Text("Info",String.Format("{0:0.0} GB free on this drive. Close Study Sidekick before installing.",free/1073741824.0));
  }catch{Text("Info","Select a writable local folder.");}
 }
 static void Update(string[] args){
  try{
   int pid;
   if(args.Length!=4 || !Int32.TryParse(args[1],out pid) || pid<1)throw new Exception("Invalid update request.");
   string location=Path.GetFullPath(args[2]);
   string target=Path.Combine(location,"Study Sidekick.exe");
   if(!File.Exists(target)||!File.Exists(Path.Combine(location,"resources","app","package.json")))throw new Exception("Please run setup manually in your existing installation folder.");
   Process parent=null;
   try{parent=Process.GetProcessById(pid);}catch(ArgumentException){}
   if(parent!=null){
    using(parent){
     if(!parent.WaitForExit(60000))throw new Exception("Close Study Sidekick and try again.");
    }
   }
   string temp=Path.Combine(Path.GetTempPath(),"Sidekick-"+Guid.NewGuid().ToString("N"));
   Directory.CreateDirectory(temp);
   try{
    string core=Path.Combine(temp,"setup.exe");
    using(var src=Resource("core"))
    using(var output=File.Create(core)){src.CopyTo(output);}
    using(var setup=Process.Start(new ProcessStartInfo(core,"/S /currentuser /D="+location){UseShellExecute=false})){
     setup.WaitForExit();
     if(setup.ExitCode!=0||!File.Exists(target))throw new Exception("Installation failed. Run the latest official installer manually.");
    }
   }finally{try{Directory.Delete(temp,true);}catch{}}
   if(args[3]=="restart")Process.Start(new ProcessStartInfo(target){WorkingDirectory=location,UseShellExecute=false});
  }catch(Exception error){
   Environment.ExitCode=1;
   MessageBox.Show(error.Message,"Study Sidekick update",MessageBoxButton.OK,MessageBoxImage.Warning);
  }
 }
 [STAThread] static void Main(string[] args){
  #if RELEASE
  if(args.Length>0 && args[0]=="--sidekick-update"){Update(args);return;}
  #endif
  using(var stream=Resource("ui")) w=(Window)XamlReader.Load(stream);
  #if PREVIEW
  preview=true;
  #endif
  Choose(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","Study Sidekick"));
  if(preview){Text("Step","DESIGN PREVIEW");Btn("Action").Content="Preview progress  →";}
  Get<Grid>("Drag").MouseLeftButtonDown+=(s,e)=>{if(e.OriginalSource==s)w.DragMove();};
  Btn("Min").Click+=(s,e)=>w.WindowState=WindowState.Minimized;
  Btn("CloseBtn").Click+=(s,e)=>w.Close();
  Btn("Cancel").Click+=(s,e)=>w.Close();
  w.Closing+=(s,e)=>e.Cancel=busy;
  Btn("Browse").Click+=(s,e)=>{
   using(var picker=new Forms.FolderBrowserDialog()){
    picker.Description="Choose a parent folder for Study Sidekick";
    if(picker.ShowDialog()==Forms.DialogResult.OK){
     string dir=picker.SelectedPath;
     Choose(Path.GetFileName(dir)=="Study Sidekick"?dir:Path.Combine(dir,"Study Sidekick"));
    }
   }
  };
  timer.Interval=TimeSpan.FromMilliseconds(180);
  timer.Tick+=(s,e)=>{var bar=Get<Border>("Bar");bar.Width+=(390-bar.Width)*.045;};
  Btn("Action").Click+=(s,e)=>{
   if(done){
    try{if(!preview)Process.Start(exe);w.Close();}catch(Exception err){Text("Info",err.Message);}
   }else Start();
  };
  new Application().Run(w);
 }
 static void Start(){
  if(busy)return;
  busy=true;
  Btn("CloseBtn").IsEnabled=Btn("Action").IsEnabled=Btn("Cancel").IsEnabled=false;
  Btn("Action").Content="Installing…";
  Get<StackPanel>("Options").Visibility=Visibility.Collapsed;
  Get<StackPanel>("Meter").Visibility=Visibility.Visible;
  Get<Border>("Bar").Width=0;
  Text("Step","02   /   INSTALLATION");
  Text("Headline","Setting up Sidekick");
  Text("Intro",preview?"Preview only. No files will be installed.":"Preparing the desktop app and local text recognition.");
  Text("Info","Preparing files…");
  var job=new BackgroundWorker();
  job.DoWork+=(s,e)=>{
   if(preview){System.Threading.Thread.Sleep(2700);return;}
   string temp=Path.Combine(Path.GetTempPath(),"Sidekick-"+Guid.NewGuid().ToString("N"));
   Directory.CreateDirectory(temp);
   try{
    string core=Path.Combine(temp,"setup.exe");
    using(var src=Resource("core"))
    using(var output=File.Create(core)){src.CopyTo(output);}
    w.Dispatcher.BeginInvoke(new Action(()=>Text("Info","Installing app files and registering shortcuts…")));
    using(var p=Process.Start(new ProcessStartInfo(core,"/S /currentuser /D="+dest){UseShellExecute=false})){
     p.WaitForExit();
     if(p.ExitCode!=0)throw new Exception("Setup returned code "+p.ExitCode+". Close the app and check disk space and folder permissions.");
    }
    if(!File.Exists(exe))throw new Exception("Could not confirm installation in the chosen folder. Check the Start menu before retrying.");
   }finally{try{Directory.Delete(temp,true);}catch{}}
  };
  job.RunWorkerCompleted+=(s,e)=>{
   timer.Stop();busy=false;
   Btn("CloseBtn").IsEnabled=Btn("Action").IsEnabled=Btn("Cancel").IsEnabled=true;
   if(e.Error!=null){
    Text("Step","SETUP INTERRUPTED");Text("Headline","Setup needs attention");
    Text("Intro","Check the installation location and try again.");
    Get<StackPanel>("Options").Visibility=Visibility.Visible;
    Get<StackPanel>("Meter").Visibility=Visibility.Collapsed;
    Text("Info",e.Error.Message);Btn("Action").Content="Try again";return;
   }
   done=true;
   Get<Border>("Bar").Width=410;
   Text("Step","03   /   COMPLETE");
   Text("Headline",preview?"Preview complete":"Sidekick is ready");
   Text("Intro",preview?"This is the final screen. No changes were made.":"Open Study Sidekick from your desktop or Start menu.");
   Text("Info",preview?"":"Ask sends notes to Sidekick and OpenAI. No personal key required.");
   Btn("Action").Content=preview?"Exit preview":"Open Sidekick  →";
   Btn("Cancel").Content="Close";
  };
  timer.Start();job.RunWorkerAsync();
 }
}
