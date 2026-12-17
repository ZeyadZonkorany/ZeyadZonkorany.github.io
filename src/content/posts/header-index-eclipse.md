---
title: "Header Index Eclipse: When Header Position Rewrites Trust"
cardTitle: "Header Index Eclipse"
description: "The server received the header intact. Why did moving it by one position make it disappear?"
date: 2026-12-18T00:12:00+02:00
category: Research
cover: eclipse
socialImage: /images/header-index-eclipse/social.png
tags: [http, headers, parsing, web-security]
draft: false
---

At position 255, the server used the identity supplied by its trusted proxy. At position 256, it ignored that identity and took a fallback path. At position 257, the trusted value returned.

The header at position 256 had not been removed or damaged. It reached the server with the same name and value as the neighboring tests. Only its position in an internal collection had changed.

I call this technique Header Index Eclipse. A parser stores the position of a security-relevant field, then later code reads that position through a smaller integer type. At certain positions, the narrowed value becomes zero. If zero also means "field not found," a present field disappears from the trust decision.

The technique treats internal position as attacker-controlled input. Most header fuzzing mutates names, values, or syntax. Header Index Eclipse keeps those properties fixed and moves a trusted item through parser-owned collections until the metadata describing it changes meaning.

> A security-relevant field can become logically absent when its internal position narrows to the parser's missing-value sentinel.

The new attack surface is the parser's position metadata. Once a request can influence that position, integer boundaries can become security boundaries.

The first confirmed implementation used trusted client-IP logic. It exposed a general primitive made of attacker-controlled collection growth, index narrowing, a zero sentinel, and a weaker fallback.

One request passes through several representations: the field list on the wire, the list admitted by the proxy, the order after the proxy appends its own metadata, the backend's filtered header collection, and the one-byte result used by the trust branch. The trigger exists in the backend's private collection. A client can control that position without seeing it directly.

```text
Internal position   Identity source selected
-----------------   ------------------------
255                 trusted proxy field
256                 fallback field
257                 trusted proxy field

511                 trusted proxy field
512                 fallback field
513                 trusted proxy field
```

That repeating one-position gap is the signature. A normal size limit fails at a boundary and stays failed. An index eclipse opens for one position, closes again, and returns at the next exact multiple of the narrowed integer range.

The anomaly occupies one internal position out of every 256. A sweep that samples positions 255 and 257 but skips 256 reports normal behavior on both sides of the bug.

## The core primitive

Many parsers keep more than a field's name and value. They also remember where the field sits, which internal collection owns it, and whether later code found it. A common shortcut uses the index itself as the presence marker:

```cpp
if (field_index)
{
    use_field();
}
```

Index zero means "missing," while every nonzero index means "present." This works until the stored index and the value returned by its accessor have different widths.

The position can be described without using the total HTTP header count. Let `T` be the trusted field, and let `M(h)` describe the backend's classification of every field that appears before it:

```text
M(h) = 1  if h enters the indexed internal collection
M(h) = 0  if h is recognized, removed, merged, or stored elsewhere

p(T) = 1 + sum(M(h)) for every field h before T
r(T) = p(T) mod 2^w
present(T) = r(T) != 0
```

Here, `p(T)` is the parser's private one-based position and `w` is the width of the value returned to the caller. With an 8-bit return value, the eclipse positions satisfy `p(T) mod 256 = 0`. The first two are 256 and 512. The model predicts the same result at later multiples; the release tests confirmed the first two cycles.

The wire-level count does not appear in this equation. Each preceding field contributes either zero or one according to backend classification. The data for `T` stays in memory throughout; the trust code loses the number used to reach it.

[![A growing header collection crosses a narrowing index](/images/header-index-eclipse/header-index-conceptual-view.png)](/images/header-index-eclipse/header-index-conceptual-view.png)

This gives Header Index Eclipse four parts:

1. A client can grow or reorder an internal collection.
2. The parser records a trusted field by its position in that collection.
3. A narrower type carries the position into a presence check.
4. Zero selects a different source, parser path, or security decision.

The fourth part determines the impact. A wrapped index with no meaningful fallback may be harmless. A wrapped index that transfers authority to client-controlled data is a security boundary failure.

## The first concrete case

The observed request path used a normal trusted-proxy arrangement:

```text
internet client
      |
      v
trusted proxy
  appends the observed client identity
      |
      v
affected HTTP server
  chooses the request identity
      |
      v
downstream IP decision
```

[![Header Index Eclipse request and trust flow](/images/header-index-eclipse/header-index-eclipse-flow.png)](/images/header-index-eclipse/header-index-eclipse-flow.png)

The tested server preferred either of two proxy-verified identity fields when the direct peer was trusted. It also understood a weaker forwarding field as a fallback source. The proxy-added field should carry more authority because the proxy derives it from the connection.

The parser stored those preferred fields in a private unknown-header collection. The source shape below uses normalized identifiers while preserving the original types and conversion:

```cpp
// Normalized identifier
short trusted_header_index;
```

```cpp
// Normalized identifiers
trusted_header_index = unknown_headers.getSize();
```

The position is held in a `short`, which is two bytes on the tested release builds. The presence accessor returned it as a one-byte `char`:

```cpp
// Normalized identifiers
char trustedHeaderIsSet() const
{
    return trusted_header_index;
}
```

The caller did not need the position. It only wanted a yes-or-no answer, so it used the returned value as a Boolean. That made the narrowing security-relevant.

```text
Position   Stored short   Returned byte   Boolean result
--------   ------------   -------------   --------------
255        0x00ff         0xff            true
256        0x0100         0x00            false
257        0x0101         0x01            true
512        0x0200         0x00            false
```

At position 256, the original `short` still contains 256. Only the accessor's result becomes zero. This is a numeric conversion rather than a reinterpretation of the two bytes, so machine byte order does not move the boundary.

Plain `char` signedness varies between builds. At position 255, `0xff` may be represented as 255 or -1; either value is true in a Boolean condition. At position 256, the tested conversions produce `0x00`, which is false under both signedness choices. The trust transition depends on the exact zero, not on the sign of neighboring values.

The source path crossed four separate locations:

- The request parser recorded the private collection's size in the trusted-header index.
- The request state declared `trusted_header_index` as a `short`.
- The presence accessor returned that member as a `char`.
- Request initialization used the accessor as a Boolean before choosing the preferred or fallback identity field.

## The number on the wire is not the index in memory

The trigger is based on an internal index, not the total number of fields visible on the wire.

```text
field appears on the wire
          |
          v
proxy accepts, drops, merges, or rewrites it
          |
          v
backend classifies the resulting name
          |
          v
field enters or bypasses the private collection
          |
          v
private position advances by one or stays unchanged
```

The tested parser separated recognized headers from fields classified as unknown. Recognized protocol fields and the fallback identity field did not advance the private collection in the same way as a distinct, unfamiliar field name. Repeating a recognized header could therefore leave the trusted field at the same internal position.

The collection used one-based positions for this metadata. To place the proxy's preferred field at position 256, the fields that came before it had to occupy positions 1 through 255 inside that private collection:

```text
Unknown fields before it   Preferred field position   Presence result
------------------------   ------------------------   ---------------
254                        255                        true
255                        256                        false
256                        257                        true
```

This distinction matters during testing. A fuzzer that mutates only values will miss the primitive. A fuzzer that counts every wire-level field may also miss it because parser classification decides which fields move the index.

## How zero changes the trust decision

The relevant control flow can be reduced to this:

```cpp
// Normalized control flow
if (trusted_proxy_mode && trustedHeaderIsSet())
{
    visitor_header = getPreferredProxyIdentity();
}
else
{
    visitor_header = getHeader(FALLBACK_IDENTITY_HEADER);
}
```

At ordinary positions, the preferred field wins. At position 256, `trustedHeaderIsSet()` returns zero and the code enters the fallback branch. The server can then derive the request identity from the weaker forwarding field instead of the field added by the trusted proxy.

Nothing has to corrupt the preferred header. Its correct value is still present. The authority switch happens because a position was mistaken for a Boolean.

[![Trusted client IP decision before and after preserving the full index](/images/header-index-eclipse/trust-decision-before-after.png)](/images/header-index-eclipse/trust-decision-before-after.png)

This is the part that makes the primitive useful beyond this case. A missing-value branch often has different trust assumptions from the main branch. Index narrowing can reach that branch without actually removing the trusted value.

## Reproducing the eclipse

I used two unmodified release builds of the affected server behind a stock reverse proxy that appended a preferred client-IP field after the incoming fields. A diagnostic endpoint recorded the selected client identity as the internal position changed. Every security-relevant name and value stayed fixed while the number of distinct unknown fields changed. This isolated the parser behavior without involving a protected resource or an application-specific payload.

The minimum comparison is three adjacent positions:

```text
Preferred field at 255   -> preferred proxy identity
Preferred field at 256   -> fallback identity
Preferred field at 257   -> preferred proxy identity
```

Repeating the test at 511, 512, and 513 separates index narrowing from an accidental parser limit. The same one-position gap at a distance of exactly 256 matches the one-byte conversion in the source.

A single changed decision at 256 still has several possible explanations: a proxy limit, a backend field ceiling, aggregate byte size, name merging, or the index conversion. The adjacent positions show that processing resumes immediately. The second cycle establishes the 256-position period. Swapping unknown names for recognized ones identifies which collection controls the period.

Useful controls include:

- Keep all header values fixed and vary only the number of preceding unknown names.
- Replace some unknown names with recognized headers and confirm that the boundary moves according to the internal collection, not the wire count.
- Remove the fallback value and confirm that position 256 no longer selects an attacker-influenced identity.
- Record the selected identity for both preferred field names; HTTP status alone is insufficient.
- Compare neighboring counts on every run so a generic field limit cannot look like an eclipse.

## Reaching the private index through real proxies

The behavior reproduced on two unmodified release builds. I carried the same logical test through two independent stock reverse proxies. No parser or proxy source code was changed.

Three limits exist on different units. A proxy can limit the number of fields. HTTP/2 peers usually apply an aggregate header-list budget measured in bytes. The backend increments its private index only for members of its unknown-header collection. Passing one limit says nothing about the other two.

The first proxy needed a higher configured header-count limit to carry the collection. The second proxy's HTTP/1 listener enforced a lower field-count ceiling, while its HTTP/2 listener accepted the list under the tested 64 KiB header-list budget and translated it to HTTP/1 upstream. The transport changed whether the boundary was reachable. The narrowing still occurred inside the backend parser.

The test matrix covered both released Linux architectures of the tested build, both preferred identity field names, two independent proxy implementations, and the 256 and 512 boundaries. The neighboring positions always restored the preferred identity.

## A reusable search pattern

A static audit for Header Index Eclipse follows one data path from collection size to fallback authority. The useful source pattern looks like this:

```text
large collection size
        |
        v
position stored in a wider integer
        |
        v
accessor returns a smaller integer
        |
        v
caller treats the result as true or false
        |
        v
zero activates a fallback with different authority
```

The relevant operations may live in separate files and functions. In the confirmed case, the parser assignment, member declaration, accessor return type, and trust branch were four different source locations. There was no explicit cast to search for; the narrowing occurred implicitly when the accessor returned the member. A source query has to follow the value across those boundaries.

Several code shapes deserve attention:

- A container's `size()`, `getSize()`, or iterator distance assigned to an index field.
- An index stored as `short`, `int`, or `size_t` but returned as `char`, `uint8_t`, or a narrow bit field.
- Zero used for both a valid conversion result and a "not found" sentinel.
- A presence function that returns the index rather than an explicit comparison.
- A missing-field branch that consults a second header, default identity, cached value, or inherited state.

## A position-aware fuzzer

A value fuzzer asks which bytes change behavior. A position-aware fuzzer asks which preceding fields contribute to the hidden index and where that index changes meaning.

The first pass learns collection membership. Insert one candidate name before the trusted field and observe whether the later boundary shifts by one. Names that move the boundary have `M(h) = 1`; names that leave it fixed have `M(h) = 0`. This maps a parser-owned collection without direct access to it.

The second pass sweeps narrow windows around powers of two while holding every security-relevant value fixed. For an 8-bit return value, useful windows are 254 to 258 and 510 to 514. A 16-bit narrowing moves the first candidate boundary to 65,536.

The fuzzer should record transport admission and the downstream security decision separately. A proxy rejection is a carrier result. A changed identity, route, authentication state, cache key, or policy result is a backend oracle. Combining them into a single HTTP-status column hides the layer that changed.

Every anomaly needs the two neighboring positions and a later cycle. The neighbors distinguish a one-slot eclipse from a permanent capacity limit. The repeated period links the black-box result to an integer width before source tracing begins.

## Where else the primitive can appear

The same design can exist anywhere a parser remembers security metadata by position. Candidate collections include forwarding chains, cookie tables, trailer fields, multipart parts, authentication results, routing captures, and protocol translation metadata.

The input does not always need hundreds of literal HTTP/1 lines. HTTP/2 and HTTP/3 represent fields as lists and often permit a large aggregate header budget. A front end may normalize or translate that list before a back end builds a second index. The useful question is which internal collection grows at each hop and which layer later narrows its position.

This also changes how boundary fuzzing should be designed. Length fuzzers usually search for crashes or permanent acceptance changes. An index-eclipse fuzzer searches for periodic decision changes surrounded by normal behavior:

```text
normal, normal, changed, normal, normal
                     +256
normal, normal, changed, normal, normal
```

That periodic shape is much less likely to be ordinary capacity handling.

## Security impact follows the fallback

In this case, the fallback can change the client address exposed to the application. Deployments may use that value for IP allowlists, rate limits, audit records, or application authorization. The consequence depends on what trusts the resulting address.

The full condition set is specific:

- An affected server runs behind a trusted proxy.
- The proxy appends the preferred identity field after client-controlled fields.
- The path carries enough distinct names to reach an eclipsed position.
- A fallback value can influence the selected identity.
- A downstream decision trusts that identity.

The primitive was demonstrated locally against stock components. I did not test it against a production site.

## Fixing the root condition

The presence accessor should return an explicit Boolean without narrowing the stored index:

```cpp
// Corrected normalized form
bool trustedHeaderIsSet() const
{
    return trusted_header_index != 0;
}
```

Returning the original `short` also preserves the value, although a Boolean return better matches the function's name and its callers.

The patched build returned the full-width value from the accessor. The slot-256 behavior no longer reproduced after that change.

A regression test should place both preferred identity fields at positions 255, 256, 257, 511, 512, and 513, then compare the selected request identity. The fallback deserves its own test: when a trusted deployment requires a proxy-supplied identity, an apparently missing preferred field should fail closed instead of transferring authority to weaker input.

## The next boundary

Header Index Eclipse gives future experiments a precise model. Move trusted metadata through parser-owned collections, keep its bytes fixed, and watch the downstream decision at exact integer boundaries. The next useful targets are components where a front end appends metadata and a later layer records that metadata by position.

The strongest signal is a periodic false absence: the item exists, its stored value is correct, and only its position causes another layer to behave as if it never arrived. A field at slot 256 should remain present or be rejected. It should never disappear because a presence check returned only its low byte.
