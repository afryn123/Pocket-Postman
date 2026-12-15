#import "ViewController.h"
#import "BundleTemplateProvider.h"
#import "PocketClipboardModule.h"
#import "PocketDatabaseModule.h"
#import "PocketSecureStorageModule.h"
#import <Lynx/LynxView.h>

@interface ViewController ()
@property(nonatomic, strong) LynxView *lynxView;
@end

@implementation ViewController

- (void)viewDidLoad {
  [super viewDidLoad];
  self.view.backgroundColor = [UIColor colorWithRed:0.06 green:0.07 blue:0.08 alpha:1];
}

/**
 * The LynxView is created once the safe area is known so the page fits between
 * the notch and the home indicator, using only the documented sizing API.
 */
- (void)viewDidLayoutSubviews {
  [super viewDidLayoutSubviews];
  if (self.lynxView) return;

  LynxConfig *config = [[LynxConfig alloc] initWithProvider:[[BundleTemplateProvider alloc] init]];
  // Names must match the TypeScript declarations in src/lib/native-modules.ts.
  [config registerModule:PocketDatabaseModule.class];
  [config registerModule:PocketSecureStorageModule.class];
  [config registerModule:PocketClipboardModule.class];

  CGRect frame = UIEdgeInsetsInsetRect(self.view.bounds, self.view.safeAreaInsets);
  LynxView *lynxView = [[LynxView alloc] initWithBuilderBlock:^(LynxViewBuilder *builder) {
    builder.config = config;
    builder.screenSize = frame.size;
    builder.fontScale = 1.0;
  }];
  lynxView.frame = frame;
  lynxView.preferredLayoutWidth = frame.size.width;
  lynxView.preferredLayoutHeight = frame.size.height;
  lynxView.layoutWidthMode = LynxViewSizeModeExact;
  lynxView.layoutHeightMode = LynxViewSizeModeExact;
  [self.view addSubview:lynxView];
  self.lynxView = lynxView;
  [lynxView loadTemplateFromURL:@"main.lynx" initData:nil];
}

@end
