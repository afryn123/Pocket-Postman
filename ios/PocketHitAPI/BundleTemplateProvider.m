#import "BundleTemplateProvider.h"

@implementation BundleTemplateProvider

- (void)loadTemplateWithUrl:(NSString *)url onComplete:(LynxTemplateLoadBlock)callback {
  NSString *path = [[NSBundle mainBundle] pathForResource:url ofType:@"bundle"];
  NSData *data = path ? [NSData dataWithContentsOfFile:path] : nil;
  if (data) {
    callback(data, nil);
  } else {
    NSString *message = [NSString stringWithFormat:@"Lynx bundle %@.bundle not found", url];
    callback(nil, [NSError errorWithDomain:@"PocketHitAPI"
                                      code:404
                                  userInfo:@{NSLocalizedDescriptionKey : message}]);
  }
}

@end
