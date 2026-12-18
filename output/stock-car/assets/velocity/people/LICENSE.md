# Third-party notices

APEX uses five GLBs from [Avatar Studio by Rohit Biradar](https://github.com/memoriesrohit/avatar-studio/tree/2fd9ec82fbe1613d40ae38aadcca3f410725f740/models).
Source files are ethan_casual.glb, emma_casual.glb, andre_casual.glb, mia_smart.glb and ryan_smart.glb.
The corresponding Rocketbox characters are Male_Adult_01, Female_Adult_01, Male_Adult_12,
Female_Adult_05 and Male_Adult_08. The GLB exports use Rocketbox motion capture and a
renamed skeleton. The local conversion in experiments/stock-car/velocity/people-assets.py
removes unused outfits, facial morphs and clips. The four retained clips are Idle, Wave,
Cheer and Clap. The two-handed phone pose and tracking are animated within APEX.

## Microsoft Rocketbox Avatar Library

The characters in `models/` and their animations are derived from the Microsoft Rocketbox Avatar Library (https://github.com/microsoft/Microsoft-Rocketbox), used under the MIT licence:

```
MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

```
