#import <Foundation/Foundation.h>
#import <Lynx/LynxTemplateProvider.h>

/** Loads `<name>.bundle` Lynx templates from the app bundle. */
@interface BundleTemplateProvider : NSObject <LynxTemplateProvider>
@end
