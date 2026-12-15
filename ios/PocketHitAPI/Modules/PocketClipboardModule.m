#import "PocketClipboardModule.h"
#import "NativeReply.h"
#import <UIKit/UIKit.h>

@implementation PocketClipboardModule

+ (NSString *)name {
  return @"PocketClipboard";
}

+ (NSDictionary<NSString *, NSString *> *)methodLookup {
  return @{@"setString" : NSStringFromSelector(@selector(setString:callback:))};
}

- (void)setString:(NSString *)text callback:(PocketJSONCallback)callback {
  dispatch_async(dispatch_get_main_queue(), ^{
    [UIPasteboard generalPasteboard].string = text;
    callback(PocketReplyValue(nil));
  });
}

@end
