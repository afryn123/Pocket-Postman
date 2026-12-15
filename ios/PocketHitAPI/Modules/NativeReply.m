#import "NativeReply.h"

NSString *PocketReplyJSON(NSDictionary *payload) {
  NSError *error = nil;
  NSData *data = [NSJSONSerialization dataWithJSONObject:payload options:0 error:&error];
  if (!data) return @"{\"error\":\"Could not encode native reply\"}";
  return [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
}

NSString *PocketReplyValue(id _Nullable value) {
  return PocketReplyJSON(@{@"value" : value ?: [NSNull null]});
}

NSString *PocketReplyError(NSString *message) {
  return PocketReplyJSON(@{@"error" : message ?: @"Unknown native error"});
}
