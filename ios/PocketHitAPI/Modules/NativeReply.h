#import <Foundation/Foundation.h>

typedef void (^PocketJSONCallback)(NSString *json);

/** Every module replies with one JSON string (see src/lib/native-modules.ts). */
NSString *PocketReplyJSON(NSDictionary *payload);
NSString *PocketReplyValue(id _Nullable value);
NSString *PocketReplyError(NSString *message);
