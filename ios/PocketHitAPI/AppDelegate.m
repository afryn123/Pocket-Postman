#import "AppDelegate.h"
#import "ViewController.h"
#import <Lynx/LynxEnv.h>

@implementation AppDelegate

- (BOOL)application:(UIApplication *)application
    didFinishLaunchingWithOptions:(NSDictionary *)launchOptions {
  // Initializes the Lynx engine. LynxService subspecs (Http, Image, Log)
  // register themselves when linked.
  [LynxEnv sharedInstance];

  self.window = [[UIWindow alloc] initWithFrame:[UIScreen mainScreen].bounds];
  self.window.rootViewController = [[ViewController alloc] init];
  [self.window makeKeyAndVisible];
  return YES;
}

@end
